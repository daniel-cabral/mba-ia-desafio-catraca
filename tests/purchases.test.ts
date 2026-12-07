import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { events, tickets, users } from "../src/db/schema";
import { signUp } from "../src/domain/accounts.server";
import { occupiedSeats, updateEvent } from "../src/domain/events.server";
import { newId } from "../src/domain/ids";
import {
	listEventsOnSale,
	listMyTickets,
	purchaseTicket,
} from "../src/domain/purchases.server";

async function makeUser(
	email: string,
	role: "participant" | "organizer",
): Promise<string> {
	const result = await signUp({ name: "User", email, password: "12345678" });
	if (!result.ok) throw new Error("sign-up failed");
	await db.update(users).set({ role }).where(eq(users.id, result.user.id));
	return result.user.id;
}

async function makeEvent(
	organizerId: string,
	input: {
		status: "draft" | "published" | "cancelled";
		capacity: number;
		priceCents: number;
		startsInDays?: number;
	},
): Promise<string> {
	const id = newId("evt");
	await db.insert(events).values({
		id,
		organizerId,
		name: `Evento ${id}`,
		startsAt: new Date(Date.now() + (input.startsInDays ?? 1) * 86_400_000),
		location: "Teatro Central",
		capacity: input.capacity,
		priceCents: input.priceCents,
		status: input.status,
	});
	return id;
}

describe("listEventsOnSale", () => {
	it("lists only published events with their free seats, ordered by start", async () => {
		const organizerId = await makeUser("org@example.com", "organizer");
		await makeEvent(organizerId, {
			status: "draft",
			capacity: 5,
			priceCents: 1000,
		});
		await makeEvent(organizerId, {
			status: "cancelled",
			capacity: 5,
			priceCents: 1000,
		});
		const later = await makeEvent(organizerId, {
			status: "published",
			capacity: 8,
			priceCents: 2000,
			startsInDays: 5,
		});
		const withTickets = await makeEvent(organizerId, {
			status: "published",
			capacity: 3,
			priceCents: 5000,
			startsInDays: 2,
		});
		const statuses = [
			"pending",
			"confirmed",
			"declined",
			"cancelled",
			"refunded",
		] as const;
		await db.insert(tickets).values(
			statuses.map((status, index) => ({
				id: `tkt_${index}`,
				eventId: withTickets,
				code: `CODE-${index}`,
				channel: "partner" as const,
				participantId: null,
				buyerEmail: "buyer@example.com",
				priceCents: 5000,
				status,
			})),
		);

		const soldOut = await makeEvent(organizerId, {
			status: "published",
			capacity: 2,
			priceCents: 3000,
			startsInDays: 3,
		});
		await db.insert(tickets).values(
			(["pending", "confirmed"] as const).map((status, index) => ({
				id: `tkt_full_${index}`,
				eventId: soldOut,
				code: `FULL-${index}`,
				channel: "partner" as const,
				participantId: null,
				buyerEmail: "buyer@example.com",
				priceCents: 3000,
				status,
			})),
		);

		const result = await listEventsOnSale();

		expect(result.map((item) => item.id)).toEqual([
			withTickets,
			soldOut,
			later,
		]);
		expect(result[0]).toMatchObject({ priceCents: 5000, availableSeats: 1 });
		expect(result[1]).toMatchObject({ priceCents: 3000, availableSeats: 0 });
		expect(result[2]).toMatchObject({ priceCents: 2000, availableSeats: 8 });
	});
});

describe("purchaseTicket", () => {
	it("creates pending tickets from the locked event row and refuses past capacity", async () => {
		const organizerId = await makeUser("org@example.com", "organizer");
		const participantId = await makeUser("buyer@example.com", "participant");
		const eventId = await makeEvent(organizerId, {
			status: "published",
			capacity: 2,
			priceCents: 10000,
		});
		const now = new Date("2030-01-01T12:00:00.000Z");

		const first = await purchaseTicket(
			{
				eventId,
				cardNumber: "4000000000000001",
				buyer: {
					channel: "storefront",
					participantId,
					email: "buyer@example.com",
				},
			},
			now,
		);

		expect(first.ok).toBe(true);
		if (!first.ok) return;
		expect(first.ticket).toMatchObject({ eventId, status: "pending" });
		expect(first.ticket.code).toMatch(/^[A-Z0-9]{8}$/);
		const [firstRow] = await db
			.select()
			.from(tickets)
			.where(eq(tickets.id, first.ticket.id));
		expect(firstRow).toMatchObject({
			channel: "storefront",
			participantId,
			buyerEmail: "buyer@example.com",
			priceCents: 10000,
			status: "pending",
			gatewayOutcome: "approved",
		});
		const firstDelay = firstRow.gatewayDueAt
			? firstRow.gatewayDueAt.getTime() - now.getTime()
			: Number.NaN;
		expect(firstDelay).toBeGreaterThanOrEqual(2000);
		expect(firstDelay).toBeLessThanOrEqual(4500);
		const dump = await db.execute<{ row: string }>(
			sql`select row_to_json(t)::text as row from tickets t where t.id = ${first.ticket.id}`,
		);
		expect(dump.rows[0].row).not.toMatch(/\d{16}/);

		await db.update(events).set({ priceCents: 15000 }).where(eq(events.id, eventId));
		const second = await purchaseTicket(
			{
				eventId,
				cardNumber: "4000000000000004",
				buyer: { channel: "partner", email: "partner@example.com" },
			},
			now,
		);

		expect(second.ok).toBe(true);
		if (!second.ok) return;
		const [secondRow] = await db
			.select()
			.from(tickets)
			.where(eq(tickets.id, second.ticket.id));
		expect(secondRow).toMatchObject({
			channel: "partner",
			participantId: null,
			buyerEmail: "partner@example.com",
			priceCents: 15000,
			gatewayOutcome: "declined",
		});
		const secondDelay = secondRow.gatewayDueAt
			? secondRow.gatewayDueAt.getTime() - now.getTime()
			: Number.NaN;
		expect(secondDelay).toBeGreaterThanOrEqual(30000);
		expect(secondDelay).toBeLessThanOrEqual(39500);
		const [unchanged] = await db
			.select()
			.from(tickets)
			.where(eq(tickets.id, first.ticket.id));
		expect(unchanged.priceCents).toBe(10000);

		const third = await purchaseTicket({
			eventId,
			cardNumber: "4000000000000001",
			buyer: { channel: "partner", email: "late@example.com" },
		});

		expect(third).toEqual({ ok: false, error: "sold_out" });
		const all = await db.select().from(tickets).where(eq(tickets.eventId, eventId));
		expect(all).toHaveLength(2);
	});

	it.each([
		["short card on a missing event", "123", "partner@example.com", "missing", "invalid_request"],
		["malformed partner e-mail", "4000000000000001", "not-an-email", "published", "invalid_request"],
		["missing event", "4000000000000001", "partner@example.com", "missing", "event_not_available"],
		["draft event", "4000000000000001", "partner@example.com", "draft", "event_not_available"],
		["cancelled event", "4000000000000001", "partner@example.com", "cancelled", "event_not_available"],
	] as const)(
		"refuses in contract order: %s",
		async (_label, cardNumber, email, target, expected) => {
			const organizerId = await makeUser("org@example.com", "organizer");
			const eventId =
				target === "missing"
					? "evt_missing"
					: await makeEvent(organizerId, {
							status: target,
							capacity: 5,
							priceCents: 1000,
						});

			const result = await purchaseTicket({
				eventId,
				cardNumber,
				buyer: { channel: "partner", email },
			});

			expect(result).toEqual({ ok: false, error: expected });
			expect(await db.select().from(tickets)).toHaveLength(0);
		},
	);
});

describe("listMyTickets", () => {
	it("returns only the participant's own tickets, newest first, with event name and code", async () => {
		const organizerId = await makeUser("org@example.com", "organizer");
		const p1 = await makeUser("p1@example.com", "participant");
		const p2 = await makeUser("p2@example.com", "participant");
		const eventId = await makeEvent(organizerId, {
			status: "published",
			capacity: 10,
			priceCents: 1000,
		});
		const [{ name: eventName }] = await db
			.select({ name: events.name })
			.from(events)
			.where(eq(events.id, eventId));
		const buy = async (
			buyer: Parameters<typeof purchaseTicket>[0]["buyer"],
			now: Date,
		) => {
			const result = await purchaseTicket(
				{ eventId, cardNumber: "4000000000000001", buyer },
				now,
			);
			if (!result.ok) throw new Error("purchase failed");
			return result.ticket.code;
		};
		const storefront = (participantId: string, email: string) =>
			({ channel: "storefront", participantId, email }) as const;
		const t0 = new Date("2030-01-01T12:00:00.000Z");
		const older = await buy(storefront(p1, "p1@example.com"), t0);
		const newer = await buy(
			storefront(p1, "p1@example.com"),
			new Date(t0.getTime() + 60_000),
		);
		const other = await buy(storefront(p2, "p2@example.com"), t0);
		await buy({ channel: "partner", email: "partner@example.com" }, t0);

		const mine = await listMyTickets(p1);
		const theirs = await listMyTickets(p2);

		expect(mine.map((ticket) => ticket.code)).toEqual([newer, older]);
		expect(mine.every((ticket) => ticket.eventName === eventName)).toBe(true);
		expect(mine.every((ticket) => ticket.status === "pending")).toBe(true);
		expect(theirs.map((ticket) => ticket.code)).toEqual([other]);
	});
});

describe("concurrency", () => {
	const rounds = [1, 2, 3, 4, 5];

	it.each(rounds)(
		"round %i: 30 simultaneous purchases of 5 seats sell exactly 5",
		async () => {
			const organizerId = await makeUser("org@example.com", "organizer");
			const eventId = await makeEvent(organizerId, {
				status: "published",
				capacity: 5,
				priceCents: 1000,
			});

			const results = await Promise.all(
				Array.from({ length: 30 }, (_, index) =>
					purchaseTicket({
						eventId,
						cardNumber: "4000000000000001",
						buyer: { channel: "partner", email: `buyer${index}@example.com` },
					}),
				),
			);

			expect(results.filter((result) => result.ok)).toHaveLength(5);
			expect(
				results.filter((result) => !result.ok && result.error === "sold_out"),
			).toHaveLength(25);
			expect(await occupiedSeats(db, eventId)).toBe(5);
		},
	);

	it.each(rounds)(
		"round %i: purchases racing a capacity cut never leave more occupied seats than capacity",
		async () => {
			const organizerId = await makeUser("org@example.com", "organizer");
			const eventId = await makeEvent(organizerId, {
				status: "published",
				capacity: 10,
				priceCents: 1000,
			});
			await db.insert(tickets).values(
				[0, 1, 2].map((index) => ({
					id: newId("tkt"),
					eventId,
					code: `SEED000${index}`,
					channel: "partner" as const,
					participantId: null,
					buyerEmail: "seed@example.com",
					priceCents: 1000,
					status: "pending" as const,
				})),
			);
			const [current] = await db
				.select()
				.from(events)
				.where(eq(events.id, eventId));
			// startsAt is wall time in Brasilia (UTC-3).
			const startsAt = new Date(current.startsAt.getTime() - 3 * 3_600_000)
				.toISOString()
				.slice(0, 16);

			const [edit] = await Promise.all([
				updateEvent(organizerId, eventId, {
					name: current.name,
					startsAt,
					location: current.location,
					capacity: "5",
					price: "10,00",
				}),
				...Array.from({ length: 10 }, (_, index) =>
					purchaseTicket({
						eventId,
						cardNumber: "4000000000000001",
						buyer: { channel: "partner", email: `buyer${index}@example.com` },
					}),
				),
			]);

			const [after] = await db
				.select()
				.from(events)
				.where(eq(events.id, eventId));
			const occupied = await occupiedSeats(db, eventId);
			expect(occupied).toBeLessThanOrEqual(after.capacity);
			if (edit.ok) {
				expect(after.capacity).toBe(5);
				expect(occupied).toBeLessThanOrEqual(5);
			} else {
				expect(edit.error).toBe("capacity_below_occupied");
				expect(after.capacity).toBe(10);
			}
		},
	);
});
