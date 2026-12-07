import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { partnerKeys } from "../src/db/schema";
import { newId } from "../src/domain/ids";
import {
	handleGetTicket,
	handleListEvents,
	handlePurchase,
} from "../src/domain/partner.server";
import { toIsoWithOffset } from "../src/lib/format";

describe("toIsoWithOffset", () => {
	it("formats in America/Sao_Paulo with the fixed -03:00 offset and no milliseconds", () => {
		expect(toIsoWithOffset(new Date("2026-12-06T00:00:00.000Z"))).toBe(
			"2026-12-05T21:00:00-03:00",
		);
		expect(toIsoWithOffset(new Date("2026-01-01T02:30:05.000Z"))).toBe(
			"2025-12-31T23:30:05-03:00",
		);
	});
});

describe("partner API key", () => {
	const url = "http://localhost/api/partner";
	const keyHeaders: Record<string, string>[] = [
		{},
		{ "X-Api-Key": "" },
		{ "X-Api-Key": "wrong" },
	];
	const calls: Record<
		string,
		(headers: Record<string, string>) => Promise<Response>
	> = {
		handleListEvents: (headers) =>
			handleListEvents(new Request(`${url}/events`, { headers })),
		handlePurchase: (headers) =>
			handlePurchase(
				new Request(`${url}/events/evt_missing/purchases`, {
					method: "POST",
					headers,
					body: JSON.stringify({ cardNumber: "123" }),
				}),
				"evt_missing",
			),
		handleGetTicket: (headers) =>
			handleGetTicket(
				new Request(`${url}/tickets/tkt_missing`, { headers }),
				"tkt_missing",
			),
	};

	it.each(
		Object.keys(calls).flatMap((name) =>
			keyHeaders.map((headers) => [name, headers] as const),
		),
	)("%s refuses %j with 401 unauthorized", async (name, headers) => {
		const response = await calls[name](headers);
		expect(response.status).toBe(401);
		expect(await response.json()).toStrictEqual({ error: "unauthorized" });
	});

	it("accepts a stored partner key", async () => {
		await db
			.insert(partnerKeys)
			.values({ id: newId("pk"), name: "Test", key: "pk_test" });
		const response = await handleListEvents(
			new Request(`${url}/events`, { headers: { "X-Api-Key": "pk_test" } }),
		);
		expect(response.status).toBe(200);
	});
});
