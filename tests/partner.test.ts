import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { events, partnerKeys, tickets, users } from "../src/db/schema";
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

describe("handleListEvents", () => {
	it("lists published events with the partner shape and the free seats", async () => {
		await db
			.insert(partnerKeys)
			.values({ id: newId("pk"), name: "Test", key: "pk_test" });
		const organizerId = newId("usr");
		await db.insert(users).values({
			id: organizerId,
			name: "Organizer",
			email: "org@example.com",
			passwordHash: "x",
			role: "organizer",
		});
		const base = {
			organizerId,
			location: "Teatro Central",
			capacity: 2,
			priceCents: 10000,
			startsAt: new Date("2027-01-10T00:00:00.000Z"),
		};
		const published = newId("evt");
		await db
			.insert(events)
			.values({ ...base, id: published, name: "Publicado", status: "published" });
		await db
			.insert(events)
			.values({ ...base, id: newId("evt"), name: "Rascunho", status: "draft" });
		await db.insert(tickets).values({
			id: newId("tkt"),
			eventId: published,
			code: "ABCD1234",
			channel: "partner",
			participantId: null,
			buyerEmail: "buyer@example.com",
			priceCents: 10000,
			status: "pending",
		});

		const response = await handleListEvents(
			new Request("http://localhost/api/partner/events", {
				headers: { "X-Api-Key": "pk_test" },
			}),
		);

		expect(response.status).toBe(200);
		expect(await response.json()).toStrictEqual([
			{
				id: published,
				name: "Publicado",
				startsAt: "2027-01-09T21:00:00-03:00",
				priceCents: 10000,
				availableSeats: 1,
			},
		]);
	});
});
