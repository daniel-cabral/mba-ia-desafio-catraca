import { eq, sql } from "drizzle-orm";
import { db } from "../db/client.server";
import { tickets } from "../db/schema";
import { type EventStatus, occupiedSeats } from "./events.server";

export type EventDashboard = {
	confirmed: number;
	pending: number;
	checkIns: number;
	availableSeats: number;
	revenueCents: number;
	refunded: number;
};

export async function getEventDashboard(event: {
	id: string;
	capacity: number;
	status: EventStatus;
}): Promise<EventDashboard> {
	const [row] = await db
		.select({
			confirmed:
				sql<number>`count(*) filter (where ${tickets.status} = 'confirmed')`.mapWith(
					Number,
				),
			pending:
				sql<number>`count(*) filter (where ${tickets.status} = 'pending')`.mapWith(
					Number,
				),
			checkIns:
				sql<number>`count(*) filter (where ${tickets.status} = 'confirmed' and ${tickets.checkedInAt} is not null)`.mapWith(
					Number,
				),
			refunded:
				sql<number>`count(*) filter (where ${tickets.status} = 'refunded')`.mapWith(
					Number,
				),
			revenueCents:
				sql<number>`coalesce(sum(${tickets.priceCents}) filter (where ${tickets.status} = 'confirmed'), 0)`.mapWith(
					Number,
				),
		})
		.from(tickets)
		.where(eq(tickets.eventId, event.id));
	const availableSeats =
		event.status === "cancelled"
			? 0
			: event.capacity - (await occupiedSeats(db, event.id));
	return { ...row, availableSeats };
}
