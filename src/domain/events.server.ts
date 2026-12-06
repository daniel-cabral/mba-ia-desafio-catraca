import { notFound } from "@tanstack/react-router";
import { and, asc, count, eq, inArray } from "drizzle-orm";
import { type Database, db } from "../db/client.server";
import { events, tickets } from "../db/schema";
import type { SessionUser } from "./accounts.server";
import { newId } from "./ids";

export type EventStatus = "draft" | "published" | "cancelled";
export type OrganizerEvent = {
	id: string;
	organizerId: string;
	name: string;
	startsAt: Date;
	location: string;
	capacity: number;
	priceCents: number;
	status: EventStatus;
};
export type EventInput = {
	name: string;
	startsAt: string;
	location: string;
	capacity: string;
	price: string;
};
export type EventField =
	| "name"
	| "startsAt"
	| "location"
	| "capacity"
	| "price";
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type FieldError = "required" | "not_future" | "invalid";

export function toOrganizerEvent(
	row: typeof events.$inferSelect,
): OrganizerEvent {
	return {
		id: row.id,
		organizerId: row.organizerId,
		name: row.name,
		startsAt: row.startsAt,
		location: row.location,
		capacity: row.capacity,
		priceCents: row.priceCents,
		status: row.status,
	};
}

export async function getOwnedEvent(
	organizerId: string,
	eventId: string,
): Promise<OrganizerEvent | null> {
	const [row] = await db
		.select()
		.from(events)
		.where(and(eq(events.id, eventId), eq(events.organizerId, organizerId)));
	return row ? toOrganizerEvent(row) : null;
}

export async function requireEventOwner(
	user: SessionUser,
	eventId: string,
): Promise<OrganizerEvent> {
	const event = await getOwnedEvent(user.id, eventId);
	if (!event) throw notFound();
	return event;
}

const INT_MAX = 2_147_483_647;
const START_FORMAT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const PRICE_FORMAT = /^(\d+)(?:[.,](\d{1,2}))?$/;

type ParsedEvent = {
	name: string;
	startsAt: Date;
	location: string;
	capacity: number;
	priceCents: number;
};
type FieldErrors = Partial<Record<EventField, FieldError>>;

export function parseEventInput(
	input: EventInput,
	now: Date = new Date(),
):
	| { ok: true; value: ParsedEvent }
	| { ok: false; error: "invalid_input"; fields: FieldErrors } {
	const fields: FieldErrors = {};
	const name = input.name.trim();
	const location = input.location.trim();
	const startsAtText = input.startsAt.trim();
	const capacityText = input.capacity.trim();
	const priceText = input.price.trim();

	if (!name) fields.name = "required";
	if (!location) fields.location = "required";

	// The form sends Brasilia time; Brazil has no daylight saving time (research R5).
	let startsAt = new Date(Number.NaN);
	if (!startsAtText) fields.startsAt = "required";
	else {
		// Date rolls impossible days over (Feb 31 becomes Mar 3), so compare the round trip.
		if (START_FORMAT.test(startsAtText)) {
			const wall = new Date(`${startsAtText}:00Z`);
			if (
				!Number.isNaN(wall.getTime()) &&
				wall.toISOString().slice(0, 16) === startsAtText
			)
				startsAt = new Date(`${startsAtText}:00-03:00`);
		}
		if (Number.isNaN(startsAt.getTime())) fields.startsAt = "invalid";
		else if (startsAt.getTime() <= now.getTime())
			fields.startsAt = "not_future";
	}

	let capacity = 0;
	if (!capacityText) fields.capacity = "required";
	else {
		capacity = /^\d+$/.test(capacityText) ? Number(capacityText) : 0;
		if (capacity < 1 || capacity > INT_MAX) fields.capacity = "invalid";
	}

	let priceCents = 0;
	if (!priceText) fields.price = "required";
	else {
		const match = PRICE_FORMAT.exec(priceText);
		if (match)
			priceCents =
				Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
		if (priceCents < 1 || priceCents > INT_MAX) fields.price = "invalid";
	}

	if (Object.keys(fields).length > 0)
		return { ok: false, error: "invalid_input", fields };
	return {
		ok: true,
		value: { name, startsAt, location, capacity, priceCents },
	};
}

export async function createEvent(
	organizerId: string,
	input: EventInput,
): Promise<
	| { ok: true; event: OrganizerEvent }
	| { ok: false; error: "invalid_input"; fields: FieldErrors }
> {
	const parsed = parseEventInput(input);
	if (!parsed.ok) return parsed;
	const [row] = await db
		.insert(events)
		.values({ id: newId("evt"), organizerId, ...parsed.value })
		.returning();
	return { ok: true, event: toOrganizerEvent(row) };
}

export async function listOrganizerEvents(
	organizerId: string,
): Promise<OrganizerEvent[]> {
	const rows = await db
		.select()
		.from(events)
		.where(eq(events.organizerId, organizerId))
		.orderBy(asc(events.startsAt));
	return rows.map(toOrganizerEvent);
}

export async function publishEvent(
	organizerId: string,
	eventId: string,
): Promise<
	| { ok: true; event: OrganizerEvent }
	| { ok: false; error: "not_found" | "event_cancelled" }
> {
	const event = await getOwnedEvent(organizerId, eventId);
	if (!event) return { ok: false, error: "not_found" };
	if (event.status === "cancelled")
		return { ok: false, error: "event_cancelled" };
	if (event.status === "published") return { ok: true, event };
	const [row] = await db
		.update(events)
		.set({ status: "published" })
		.where(and(eq(events.id, eventId), eq(events.status, "draft")))
		.returning();
	if (row) return { ok: true, event: toOrganizerEvent(row) };
	// Lost a race against another write: report the state it left behind.
	const current = await getOwnedEvent(organizerId, eventId);
	if (!current) return { ok: false, error: "not_found" };
	if (current.status === "cancelled")
		return { ok: false, error: "event_cancelled" };
	return { ok: true, event: current };
}

export async function occupiedSeats(
	tx: Database | Transaction,
	eventId: string,
): Promise<number> {
	const [row] = await tx
		.select({ occupied: count() })
		.from(tickets)
		.where(
			and(
				eq(tickets.eventId, eventId),
				inArray(tickets.status, ["pending", "confirmed"]),
			),
		);
	return row.occupied;
}

export async function updateEvent(
	organizerId: string,
	eventId: string,
	input: EventInput,
): Promise<
	| { ok: true; event: OrganizerEvent }
	| { ok: false; error: "not_found" | "event_cancelled" }
	| { ok: false; error: "invalid_input"; fields: FieldErrors }
	| { ok: false; error: "capacity_below_occupied"; occupied: number }
> {
	return db.transaction(async (tx) => {
		// The event row is the seat mutex (research R4): lock it before anything else.
		const [locked] = await tx
			.select()
			.from(events)
			.where(and(eq(events.id, eventId), eq(events.organizerId, organizerId)))
			.for("update");
		if (!locked) return { ok: false, error: "not_found" } as const;
		if (locked.status === "cancelled")
			return { ok: false, error: "event_cancelled" } as const;
		const parsed = parseEventInput(input);
		if (!parsed.ok) return parsed;
		const occupied = await occupiedSeats(tx, eventId);
		if (parsed.value.capacity < occupied)
			return { ok: false, error: "capacity_below_occupied", occupied } as const;
		const [row] = await tx
			.update(events)
			.set(parsed.value)
			.where(eq(events.id, eventId))
			.returning();
		return { ok: true, event: toOrganizerEvent(row) } as const;
	});
}
