import { and, eq } from "drizzle-orm";
import { db } from "../db/client.server";
import { events, tickets } from "../db/schema";
import { transitionTickets } from "./tickets.server";

export async function cancelEvent(
	organizerId: string,
	eventId: string,
): Promise<
	| { ok: true; refunded: number; cancelled: number }
	| { ok: false; error: "not_found" | "not_cancellable" }
> {
	return db.transaction(async (tx) => {
		// The event row is the seat mutex shared with purchaseTicket (research R1).
		const [locked] = await tx
			.select()
			.from(events)
			.where(and(eq(events.id, eventId), eq(events.organizerId, organizerId)))
			.for("update");
		if (!locked) return { ok: false, error: "not_found" } as const;
		if (locked.status !== "published")
			return { ok: false, error: "not_cancellable" } as const;
		await tx
			.update(events)
			.set({ status: "cancelled" })
			.where(eq(events.id, eventId));
		const where = eq(tickets.eventId, eventId);
		const cancelled = await transitionTickets(
			tx,
			"pending",
			"cancelled",
			where,
		);
		const refunded = await transitionTickets(
			tx,
			"confirmed",
			"refunded",
			where,
		);
		return {
			ok: true,
			refunded: refunded.length,
			cancelled: cancelled.length,
		} as const;
	});
}
