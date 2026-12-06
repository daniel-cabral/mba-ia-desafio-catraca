import { notFound } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";
import { type Database, db } from "../db/client.server";
import { events } from "../db/schema";
import type { SessionUser } from "./accounts.server";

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
export type Transaction = Parameters<
	Parameters<Database["transaction"]>[0]
>[0];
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
