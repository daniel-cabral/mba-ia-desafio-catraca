import { eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { events, tickets, users } from "../src/db/schema";
import { cancelEvent } from "../src/domain/cancellation.server";
import type { EventStatus } from "../src/domain/events.server";
import {
	purchaseTicket,
	type TicketStatus,
} from "../src/domain/purchases.server";

async function makeOrganizer(id: string): Promise<void> {
	await db.insert(users).values({
		id,
		name: "Organizer",
		email: `${id}@example.com`,
		passwordHash: "x",
		role: "organizer",
	});
}

async function makeEvent(
	id: string,
	organizerId: string,
	status: EventStatus,
): Promise<void> {
	await db.insert(events).values({
		id,
		organizerId,
		name: `Evento ${id}`,
		startsAt: new Date(Date.now() + 86_400_000),
		location: "Teatro Central",
		capacity: 10,
		priceCents: 1000,
		status,
	});
}

async function makeTicket(
	id: string,
	eventId: string,
	status: TicketStatus,
	checkedInAt: Date | null = null,
): Promise<void> {
	await db.insert(tickets).values({
		id,
		eventId,
		code: id.toUpperCase(),
		channel: "partner",
		buyerEmail: "buyer@example.com",
		priceCents: 1000,
		status,
		checkedInAt,
	});
}

async function snapshot() {
	const eventRows = await db
		.select({ id: events.id, status: events.status })
		.from(events)
		.orderBy(events.id);
	const ticketRows = await db
		.select({
			id: tickets.id,
			status: tickets.status,
			checkedInAt: tickets.checkedInAt,
		})
		.from(tickets)
		.orderBy(tickets.id);
	return { eventRows, ticketRows };
}

describe("cancelEvent", () => {
	it("cancels the event and moves pending and confirmed tickets, leaving others alone", async () => {
		await makeOrganizer("usr_a");
		await makeEvent("evt_1", "usr_a", "published");
		await makeEvent("evt_other", "usr_a", "published");
		const checkedInAt = new Date("2030-01-01T10:00:00.000Z");
		await makeTicket("tkt_pending", "evt_1", "pending");
		await makeTicket("tkt_confirmed", "evt_1", "confirmed");
		await makeTicket("tkt_checked_in", "evt_1", "confirmed", checkedInAt);
		await makeTicket("tkt_declined", "evt_1", "declined");
		await makeTicket("tkt_other", "evt_other", "confirmed");

		expect(await cancelEvent("usr_a", "evt_1")).toEqual({
			ok: true,
			refunded: 2,
			cancelled: 1,
		});

		const [event] = await db
			.select({ status: events.status })
			.from(events)
			.where(eq(events.id, "evt_1"));
		expect(event.status).toBe("cancelled");
		const rows = await db
			.select({
				id: tickets.id,
				status: tickets.status,
				checkedInAt: tickets.checkedInAt,
			})
			.from(tickets)
			.orderBy(tickets.id);
		expect(rows).toEqual([
			{ id: "tkt_checked_in", status: "refunded", checkedInAt },
			{ id: "tkt_confirmed", status: "refunded", checkedInAt: null },
			{ id: "tkt_declined", status: "declined", checkedInAt: null },
			{ id: "tkt_other", status: "confirmed", checkedInAt: null },
			{ id: "tkt_pending", status: "cancelled", checkedInAt: null },
		]);
	});

	it.each([
		["a draft event", "usr_a", "evt_1", "draft", "not_cancellable"],
		["a cancelled event", "usr_a", "evt_1", "cancelled", "not_cancellable"],
		["another organizer's event", "usr_b", "evt_1", "published", "not_found"],
		["a missing event", "usr_a", "evt_missing", "published", "not_found"],
	] as const)(
		"refuses %s and changes nothing",
		async (_label, organizerId, eventId, status, error) => {
			await makeOrganizer("usr_a");
			await makeOrganizer("usr_b");
			await makeEvent("evt_1", "usr_a", status);
			await makeTicket("tkt_pending", "evt_1", "pending");
			await makeTicket("tkt_confirmed", "evt_1", "confirmed");
			const before = await snapshot();

			expect(await cancelEvent(organizerId, eventId)).toEqual({
				ok: false,
				error,
			});
			expect(await snapshot()).toEqual(before);
		},
	);
});

describe("concurrency", () => {
	it.each([1, 2, 3])(
		"round %i: purchases racing a cancel leave no live ticket and every sale ends cancelled",
		async () => {
			await makeOrganizer("usr_a");
			await db.insert(events).values({
				id: "evt_race",
				organizerId: "usr_a",
				name: "Evento race",
				startsAt: new Date(Date.now() + 86_400_000),
				location: "Teatro Central",
				capacity: 20,
				priceCents: 1000,
				status: "published",
			});

			const [cancel, ...purchases] = await Promise.all([
				cancelEvent("usr_a", "evt_race"),
				...Array.from({ length: 15 }, (_, index) =>
					purchaseTicket({
						eventId: "evt_race",
						cardNumber: "4000000000000001",
						buyer: { channel: "partner", email: `buyer${index}@example.com` },
					}),
				),
			]);

			expect(cancel).toMatchObject({ ok: true });
			for (const purchase of purchases)
				expect(purchase.ok || purchase.error === "event_not_available").toBe(
					true,
				);
			const live = await db
				.select({ id: tickets.id })
				.from(tickets)
				.where(inArray(tickets.status, ["pending", "confirmed"]));
			expect(live).toHaveLength(0);
			const cancelled = await db
				.select({ id: tickets.id })
				.from(tickets)
				.where(eq(tickets.status, "cancelled"));
			expect(cancelled).toHaveLength(purchases.filter((p) => p.ok).length);
		},
	);
});
