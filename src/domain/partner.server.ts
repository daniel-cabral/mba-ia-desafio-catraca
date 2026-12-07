import { eq } from "drizzle-orm";
import { db } from "../db/client.server";
import { partnerKeys } from "../db/schema";
import { toIsoWithOffset } from "../lib/format";
import { listEventsOnSale } from "./purchases.server";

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
	_eventId: string,
): Promise<Response> {
	if (!(await authenticatePartner(request))) {
		return jsonError(401, "unauthorized");
	}
	return jsonError(501, "not_implemented");
}

export async function handleGetTicket(
	request: Request,
	_ticketId: string,
): Promise<Response> {
	if (!(await authenticatePartner(request))) {
		return jsonError(401, "unauthorized");
	}
	return jsonError(501, "not_implemented");
}
