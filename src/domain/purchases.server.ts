import { asc, count, eq, sql } from "drizzle-orm";
import { db } from "../db/client.server";
import { events, tickets } from "../db/schema";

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
