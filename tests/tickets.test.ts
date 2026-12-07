import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { events, tickets, users } from "../src/db/schema";
import {
	ALLOWED_TRANSITIONS,
	resolveDueTickets,
	transitionTickets,
} from "../src/domain/tickets.server";
import type {
	GatewayOutcome,
	TicketStatus,
} from "../src/domain/purchases.server";

async function makeEvent(): Promise<string> {
	await db.insert(users).values({
		id: "usr_org",
		name: "Organizer",
		email: "org@example.com",
		passwordHash: "x",
		role: "organizer",
	});
	await db.insert(events).values({
		id: "evt_1",
		organizerId: "usr_org",
		name: "Evento",
		startsAt: new Date(Date.now() + 86_400_000),
		location: "Teatro Central",
		capacity: 10,
		priceCents: 1000,
		status: "published",
	});
	return "evt_1";
}

async function insertTicket(
	id: string,
	status: TicketStatus,
	gateway: { outcome: GatewayOutcome; dueAt: Date } | null = null,
): Promise<void> {
	await db.insert(tickets).values({
		id,
		eventId: "evt_1",
		code: id.toUpperCase(),
		channel: "partner",
		buyerEmail: "buyer@example.com",
		priceCents: 1000,
		status,
		gatewayOutcome: gateway?.outcome ?? null,
		gatewayDueAt: gateway?.dueAt ?? null,
	});
}

async function statusOf(id: string): Promise<TicketStatus> {
	const [row] = await db
		.select({ status: tickets.status })
		.from(tickets)
		.where(eq(tickets.id, id));
	return row.status;
}

describe("transitionTickets", () => {
	it.each([
		["pending", "confirmed"],
		["pending", "declined"],
		["pending", "cancelled"],
		["confirmed", "refunded"],
	] as const)("moves a %s ticket to %s", async (from, to) => {
		await makeEvent();
		await insertTicket("tkt_a", from);
		const changed = await transitionTickets(
			db,
			from,
			to,
			eq(tickets.id, "tkt_a"),
		);
		expect(changed).toEqual(["tkt_a"]);
		expect(await statusOf("tkt_a")).toBe(to);
	});

	it.each([
		["declined", "confirmed"],
		["cancelled", "confirmed"],
		["refunded", "confirmed"],
		["confirmed", "declined"],
		["pending", "refunded"],
		["confirmed", "pending"],
	] as const)("rejects %s to %s and leaves the row unchanged", async (from, to) => {
		await makeEvent();
		await insertTicket("tkt_a", from);
		await expect(
			transitionTickets(db, from, to, eq(tickets.id, "tkt_a")),
		).rejects.toThrow();
		expect(await statusOf("tkt_a")).toBe(from);
	});

	it("changes nothing when the ticket already left the expected status", async () => {
		await makeEvent();
		await insertTicket("tkt_a", "cancelled");
		const changed = await transitionTickets(
			db,
			"pending",
			"confirmed",
			eq(tickets.id, "tkt_a"),
		);
		expect(changed).toEqual([]);
		expect(await statusOf("tkt_a")).toBe("cancelled");
	});

	it("allows only the transitions of the contract", () => {
		expect(ALLOWED_TRANSITIONS).toEqual({
			pending: ["confirmed", "declined", "cancelled"],
			confirmed: ["refunded"],
			declined: [],
			cancelled: [],
			refunded: [],
		});
	});
});

describe("resolveDueTickets", () => {
	it("applies the gateway answer of due pending tickets once", async () => {
		await makeEvent();
		const now = new Date("2030-01-01T00:00:00.000Z");
		const at = (offsetMs: number) => new Date(now.getTime() + offsetMs);
		await insertTicket("tkt_due_ok", "pending", {
			outcome: "approved",
			dueAt: at(-1),
		});
		await insertTicket("tkt_due_no", "pending", {
			outcome: "declined",
			dueAt: at(0),
		});
		await insertTicket("tkt_future", "pending", {
			outcome: "approved",
			dueAt: at(1),
		});
		await insertTicket("tkt_cancelled", "cancelled", {
			outcome: "approved",
			dueAt: at(-1),
		});
		await insertTicket("tkt_no_due", "pending");

		expect(await resolveDueTickets(now)).toEqual({
			confirmed: ["tkt_due_ok"],
			declined: ["tkt_due_no"],
		});
		const rows = await db
			.select({ id: tickets.id, status: tickets.status })
			.from(tickets)
			.orderBy(sql`${tickets.id}`);
		expect(rows).toEqual([
			{ id: "tkt_cancelled", status: "cancelled" },
			{ id: "tkt_due_no", status: "declined" },
			{ id: "tkt_due_ok", status: "confirmed" },
			{ id: "tkt_future", status: "pending" },
			{ id: "tkt_no_due", status: "pending" },
		]);

		expect(await resolveDueTickets(now)).toEqual({
			confirmed: [],
			declined: [],
		});
	});
});
