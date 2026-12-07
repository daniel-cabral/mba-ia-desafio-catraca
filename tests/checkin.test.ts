import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { events, tickets, users } from "../src/db/schema";
import { checkIn, normalizeCode } from "../src/domain/checkin.server";
import type { EventStatus } from "../src/domain/events.server";
import type { TicketStatus } from "../src/domain/purchases.server";

async function makeEvents(status: EventStatus): Promise<void> {
	await db.insert(users).values({
		id: "usr_org",
		name: "Organizer",
		email: "org@example.com",
		passwordHash: "x",
		role: "organizer",
	});
	for (const [id, eventStatus] of [
		["evt_main", status],
		["evt_other", "published"],
	] as const) {
		await db.insert(events).values({
			id,
			organizerId: "usr_org",
			name: id,
			startsAt: new Date(Date.now() + 86_400_000),
			location: "Teatro Central",
			capacity: 10,
			priceCents: 1000,
			status: eventStatus,
		});
	}
}

async function insertTicket(
	eventId: string,
	status: TicketStatus,
	checkedInAt: Date | null = null,
): Promise<void> {
	await db.insert(tickets).values({
		id: "tkt_1",
		eventId,
		code: "ABCD2345",
		channel: "partner",
		buyerEmail: "buyer@example.com",
		priceCents: 1000,
		status,
		checkedInAt,
	});
}

describe("checkIn", () => {
	it.each([
		{
			name: "unknown code",
			eventStatus: "published",
			ticket: null,
			code: "ZZZZZZZZ",
			expected: "invalid_ticket",
		},
		{
			name: "confirmed code of another event",
			eventStatus: "published",
			ticket: { eventId: "evt_other", status: "confirmed" },
			code: "ABCD2345",
			expected: "invalid_ticket",
		},
		{
			name: "cancelled event, refunded ticket of its own",
			eventStatus: "cancelled",
			ticket: { eventId: "evt_main", status: "refunded" },
			code: "ABCD2345",
			expected: "event_cancelled",
		},
		{
			name: "cancelled event, code of another event",
			eventStatus: "cancelled",
			ticket: { eventId: "evt_other", status: "confirmed" },
			code: "ABCD2345",
			expected: "invalid_ticket",
		},
		{
			name: "pending",
			eventStatus: "published",
			ticket: { eventId: "evt_main", status: "pending" },
			code: "ABCD2345",
			expected: "not_confirmed",
		},
		{
			name: "declined",
			eventStatus: "published",
			ticket: { eventId: "evt_main", status: "declined" },
			code: "ABCD2345",
			expected: "not_confirmed",
		},
		{
			name: "confirmed and already checked in",
			eventStatus: "published",
			ticket: {
				eventId: "evt_main",
				status: "confirmed",
				checkedInAt: new Date("2030-01-01T00:00:00.000Z"),
			},
			code: "ABCD2345",
			expected: "already_used",
		},
		{
			name: "confirmed and not checked in",
			eventStatus: "published",
			ticket: { eventId: "evt_main", status: "confirmed" },
			code: "ABCD2345",
			expected: "admitted",
		},
		{
			name: "confirmed and not checked in, code typed lowercase with spaces",
			eventStatus: "published",
			ticket: { eventId: "evt_main", status: "confirmed" },
			code: " abcd2345 ",
			expected: "admitted",
		},
	] as const)("$name gives $expected", async (row) => {
		await makeEvents(row.eventStatus);
		if (row.ticket) {
			await insertTicket(
				row.ticket.eventId,
				row.ticket.status,
				"checkedInAt" in row.ticket ? row.ticket.checkedInAt : null,
			);
		}
		expect(await checkIn("evt_main", normalizeCode(row.code))).toBe(row.expected);
	});

	it("records the check-in once and leaves the status alone", async () => {
		await makeEvents("published");
		await insertTicket("evt_main", "confirmed");
		const now = new Date("2030-01-01T10:00:00.000Z");

		expect(await checkIn("evt_main", "ABCD2345", now)).toBe("admitted");
		const [first] = await db
			.select({ status: tickets.status, checkedInAt: tickets.checkedInAt })
			.from(tickets)
			.where(eq(tickets.id, "tkt_1"));
		expect(first).toEqual({ status: "confirmed", checkedInAt: now });

		const later = new Date("2030-01-01T11:00:00.000Z");
		expect(await checkIn("evt_main", "ABCD2345", later)).toBe("already_used");
		const [second] = await db
			.select({ checkedInAt: tickets.checkedInAt })
			.from(tickets)
			.where(eq(tickets.id, "tkt_1"));
		expect(second.checkedInAt).toEqual(now);
	});
});

describe("concurrency", () => {
	it.each([1, 2, 3])(
		"round %i: ten simultaneous attempts admit exactly one",
		async () => {
			await makeEvents("published");
			await insertTicket("evt_main", "confirmed");

			const results = await Promise.all(
				Array.from({ length: 10 }, () => checkIn("evt_main", "ABCD2345")),
			);

			const count = (outcome: string) =>
				results.filter((result) => result === outcome).length;
			expect(count("admitted")).toBe(1);
			expect(count("already_used")).toBe(9);
		},
	);
});
