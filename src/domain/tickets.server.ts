import { and, eq, lte, type SQL } from "drizzle-orm";
import { type Database, db } from "../db/client.server";
import { tickets } from "../db/schema";
import type { Transaction } from "./events.server";
import type { TicketStatus } from "./purchases.server";

export const ALLOWED_TRANSITIONS: Record<
	TicketStatus,
	readonly TicketStatus[]
> = {
	pending: ["confirmed", "declined", "cancelled"],
	confirmed: ["refunded"],
	declined: [],
	cancelled: [],
	refunded: [],
};

// The only writer of tickets.status after the insert. The `status = from`
// condition makes a stale caller (a late gateway answer) change nothing.
export async function transitionTickets(
	tx: Database | Transaction,
	from: TicketStatus,
	to: TicketStatus,
	where: SQL,
): Promise<string[]> {
	if (!ALLOWED_TRANSITIONS[from].includes(to))
		throw new Error(`Ticket transition not allowed: ${from} to ${to}`);
	const rows = await tx
		.update(tickets)
		.set({ status: to })
		.where(and(eq(tickets.status, from), where))
		.returning({ id: tickets.id });
	return rows.map((row) => row.id);
}

export async function resolveDueTickets(
	now: Date = new Date(),
): Promise<{ confirmed: string[]; declined: string[] }> {
	const due = lte(tickets.gatewayDueAt, now);
	return db.transaction(async (tx) => ({
		confirmed: await transitionTickets(
			tx,
			"pending",
			"confirmed",
			and(due, eq(tickets.gatewayOutcome, "approved")) as SQL,
		),
		declined: await transitionTickets(
			tx,
			"pending",
			"declined",
			and(due, eq(tickets.gatewayOutcome, "declined")) as SQL,
		),
	}));
}
