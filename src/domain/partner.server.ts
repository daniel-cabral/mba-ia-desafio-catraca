import { eq } from "drizzle-orm";
import { db } from "../db/client.server";
import { partnerKeys, tickets } from "../db/schema";
import { toIsoWithOffset } from "../lib/format";
import { listEventsOnSale, purchaseTicket } from "./purchases.server";

function jsonError(status: number, code: string): Response {
	return Response.json({ error: code }, { status });
}

export async function authenticatePartner(request: Request): Promise<boolean> {
	const key = request.headers.get("x-api-key");
	if (!key) return false;
	const rows = await db
		.select({ id: partnerKeys.id })
		.from(partnerKeys)
		.where(eq(partnerKeys.key, key))
		.limit(1);
	return rows.length > 0;
}

export async function handleListEvents(request: Request): Promise<Response> {
	if (!(await authenticatePartner(request))) {
		return jsonError(401, "unauthorized");
	}
	const onSale = await listEventsOnSale();
	return Response.json(
		onSale.map((event) => ({
			id: event.id,
			name: event.name,
			startsAt: toIsoWithOffset(event.startsAt),
			priceCents: event.priceCents,
			availableSeats: event.availableSeats,
		})),
	);
}

export async function handlePurchase(
	request: Request,
	eventId: string,
): Promise<Response> {
	if (!(await authenticatePartner(request))) {
		return jsonError(401, "unauthorized");
	}
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return jsonError(422, "invalid_request");
	}
	const { buyerEmail, cardNumber } = (body ?? {}) as Record<string, unknown>;
	if (typeof buyerEmail !== "string" || typeof cardNumber !== "string") {
		return jsonError(422, "invalid_request");
	}
	const result = await purchaseTicket({
		eventId,
		cardNumber,
		buyer: { channel: "partner", email: buyerEmail },
	});
	if (!result.ok) {
		const status = {
			invalid_request: 422,
			event_not_available: 404,
			sold_out: 409,
		}[result.error];
		return jsonError(status, result.error);
	}
	return Response.json(
		{
			ticketId: result.ticket.id,
			code: result.ticket.code,
			status: result.ticket.status,
		},
		{ status: 202 },
	);
}

export async function handleGetTicket(
	request: Request,
	ticketId: string,
): Promise<Response> {
	if (!(await authenticatePartner(request))) {
		return jsonError(401, "unauthorized");
	}
	const [row] = await db
		.select({
			id: tickets.id,
			code: tickets.code,
			eventId: tickets.eventId,
			status: tickets.status,
			checkedInAt: tickets.checkedInAt,
		})
		.from(tickets)
		.where(eq(tickets.id, ticketId))
		.limit(1);
	if (!row) return jsonError(404, "ticket_not_found");
	return Response.json({
		ticketId: row.id,
		code: row.code,
		eventId: row.eventId,
		status: row.status,
		checkedIn: row.checkedInAt !== null,
	});
}
