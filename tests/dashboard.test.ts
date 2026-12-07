import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { events, tickets, users } from "../src/db/schema";
import { getEventDashboard } from "../src/domain/dashboard.server";
import type { EventStatus } from "../src/domain/events.server";
import type { TicketStatus } from "../src/domain/purchases.server";

type Row = [status: TicketStatus, priceCents: number, checkedIn?: boolean];

async function seedEvent(
	id: string,
	status: EventStatus,
	capacity: number,
	rows: Row[],
): Promise<void> {
	await db
		.insert(users)
		.values({
			id: "usr_org",
			name: "Organizer",
			email: "org@example.com",
			passwordHash: "x",
			role: "organizer",
		})
		.onConflictDoNothing();
	await db.insert(events).values({
		id,
		organizerId: "usr_org",
		name: "Evento",
		startsAt: new Date(Date.now() + 86_400_000),
		location: "Teatro Central",
		capacity,
		priceCents: 10000,
		status,
	});
	for (const [index, [ticketStatus, priceCents, checkedIn]] of rows.entries()) {
		await db.insert(tickets).values({
			id: `tkt_${id}_${index}`,
			eventId: id,
			code: `CODE-${id}-${index}`,
			channel: "partner",
			buyerEmail: "buyer@example.com",
			priceCents,
			status: ticketStatus,
			checkedInAt: checkedIn ? new Date() : null,
		});
	}
}

describe("getEventDashboard", () => {
	it.each([
		[
			"published event with tickets in every status at two prices",
			"published" as const,
			10,
			[
				["confirmed", 10000, true],
				["confirmed", 15000],
				["pending", 15000],
				["declined", 10000],
				["refunded", 10000],
				["cancelled", 10000],
			] as Row[],
			{
				confirmed: 2,
				pending: 1,
				checkIns: 1,
				availableSeats: 7,
				revenueCents: 25000,
				refunded: 1,
			},
		],
		[
			"cancelled event",
			"cancelled" as const,
			5,
			[
				["refunded", 10000, true],
				["refunded", 10000],
				["cancelled", 10000],
			] as Row[],
			{
				confirmed: 0,
				pending: 0,
				checkIns: 0,
				availableSeats: 0,
				revenueCents: 0,
				refunded: 2,
			},
		],
		[
			"event without tickets",
			"published" as const,
			4,
			[] as Row[],
			{
				confirmed: 0,
				pending: 0,
				checkIns: 0,
				availableSeats: 4,
				revenueCents: 0,
				refunded: 0,
			},
		],
	])("%s", async (_label, status, capacity, rows, expected) => {
		await seedEvent("evt_a", status, capacity, rows);
		// A confirmed, checked-in ticket of another event must never be counted.
		await seedEvent("evt_b", "published", 10, [["confirmed", 99000, true]]);

		expect(
			await getEventDashboard({ id: "evt_a", capacity, status }),
		).toStrictEqual(expected);
	});
});
