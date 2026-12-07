import { and, eq } from "drizzle-orm";
import { db } from "../db/client.server";
import { events, tickets } from "../db/schema";

export type CheckInResult =
	| "invalid_ticket"
	| "event_cancelled"
	| "not_confirmed"
	| "already_used"
	| "admitted";

// Decides the R10 message in order and records the check-in once. The row lock
// on the ticket makes a concurrent attempt wait and then read checked_in_at set.
// `code` is matched exactly; normalization is the server function's job.
export async function checkIn(
	eventId: string,
	code: string,
	now: Date = new Date(),
): Promise<CheckInResult> {
	return db.transaction(async (tx) => {
		const [row] = await tx
			.select({
				id: tickets.id,
				status: tickets.status,
				checkedInAt: tickets.checkedInAt,
				eventStatus: events.status,
			})
			.from(tickets)
			.innerJoin(events, eq(events.id, tickets.eventId))
			.where(and(eq(tickets.code, code), eq(tickets.eventId, eventId)))
			.for("update", { of: tickets });
		if (!row) return "invalid_ticket";
		if (row.eventStatus === "cancelled") return "event_cancelled";
		if (row.status !== "confirmed") return "not_confirmed";
		if (row.checkedInAt) return "already_used";
		await tx
			.update(tickets)
			.set({ checkedInAt: now })
			.where(eq(tickets.id, row.id));
		return "admitted";
	});
}
