import { randomInt } from "node:crypto";
import { asc, count, desc, eq, sql } from "drizzle-orm";
import { db } from "../db/client.server";
import { events, tickets } from "../db/schema";
import { occupiedSeats } from "./events.server";
import { isValidCardNumber, simulateGateway } from "./gateway";
import { newId } from "./ids";

export type TicketStatus =
	| "pending"
	| "confirmed"
	| "declined"
	| "cancelled"
	| "refunded";
export type GatewayOutcome = "approved" | "declined";
export type Buyer =
	| { channel: "storefront"; participantId: string; email: string }
	| { channel: "partner"; email: string };
export type PurchaseError =
	| "invalid_request"
	| "event_not_available"
	| "sold_out";
export type PurchasedTicket = {
	id: string;
	code: string;
	eventId: string;
	status: "pending";
};
export type EventOnSale = {
	id: string;
	name: string;
	startsAt: Date;
	location: string;
	priceCents: number;
	availableSeats: number;
};
export type MyTicket = {
	id: string;
	code: string;
	status: TicketStatus;
	eventName: string;
	createdAt: Date;
};

export async function listEventsOnSale(): Promise<EventOnSale[]> {
	const occupied = count(
		sql`case when ${tickets.status} in ('pending', 'confirmed') then 1 end`,
	);
	const rows = await db
		.select({
			id: events.id,
			name: events.name,
			startsAt: events.startsAt,
			location: events.location,
			priceCents: events.priceCents,
			capacity: events.capacity,
			occupied,
		})
		.from(events)
		.leftJoin(tickets, eq(tickets.eventId, events.id))
		.where(eq(events.status, "published"))
		.groupBy(events.id)
		.orderBy(asc(events.startsAt));
	return rows.map(({ capacity, occupied, ...event }) => ({
		...event,
		availableSeats: capacity - occupied,
	}));
}

const CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_ATTEMPTS = 3;

function newTicketCode(): string {
	let code = "";
	for (let i = 0; i < 8; i++)
		code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
	return code;
}

// Drizzle may wrap the driver error, so look at the cause as well.
function isCodeCollision(error: unknown): boolean {
	const candidates = [error, (error as { cause?: unknown } | null)?.cause];
	return candidates.some((candidate) => {
		const pgError = candidate as {
			code?: string;
			constraint?: string;
		} | null;
		return (
			pgError?.code === "23505" && pgError.constraint === "tickets_code_unique"
		);
	});
}

export async function purchaseTicket(
	input: { eventId: string; cardNumber: string; buyer: Buyer },
	now: Date = new Date(),
): Promise<
	{ ok: true; ticket: PurchasedTicket } | { ok: false; error: PurchaseError }
> {
	const { eventId, cardNumber, buyer } = input;
	if (
		!isValidCardNumber(cardNumber) ||
		(buyer.channel === "partner" && !EMAIL_FORMAT.test(buyer.email))
	)
		return { ok: false, error: "invalid_request" };
	const { outcome, delayMs } = simulateGateway(cardNumber);

	for (let attempt = 1; ; attempt++) {
		try {
			return await db.transaction(async (tx) => {
				// The event row is the seat mutex shared with updateEvent (research R1).
				const [event] = await tx
					.select()
					.from(events)
					.where(eq(events.id, eventId))
					.for("update");
				if (!event || event.status !== "published")
					return { ok: false, error: "event_not_available" } as const;
				if ((await occupiedSeats(tx, eventId)) >= event.capacity)
					return { ok: false, error: "sold_out" } as const;
				const [ticket] = await tx
					.insert(tickets)
					.values({
						id: newId("tkt"),
						eventId,
						code: newTicketCode(),
						channel: buyer.channel,
						participantId:
							buyer.channel === "storefront" ? buyer.participantId : null,
						buyerEmail: buyer.email,
						priceCents: event.priceCents,
						gatewayOutcome: outcome,
						gatewayDueAt: new Date(now.getTime() + delayMs),
					})
					.returning({ id: tickets.id, code: tickets.code });
				return {
					ok: true,
					ticket: { ...ticket, eventId, status: "pending" },
				} as const;
			});
		} catch (error) {
			if (attempt >= CODE_ATTEMPTS || !isCodeCollision(error)) throw error;
		}
	}
}

export async function listMyTickets(
	participantId: string,
): Promise<MyTicket[]> {
	return db
		.select({
			id: tickets.id,
			code: tickets.code,
			status: tickets.status,
			eventName: events.name,
			createdAt: tickets.createdAt,
		})
		.from(tickets)
		.innerJoin(events, eq(events.id, tickets.eventId))
		.where(eq(tickets.participantId, participantId))
		.orderBy(desc(tickets.createdAt));
}
