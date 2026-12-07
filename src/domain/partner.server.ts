import { eq } from "drizzle-orm";
import { db } from "../db/client.server";
import { partnerKeys } from "../db/schema";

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
