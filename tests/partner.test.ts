import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { events, partnerKeys, tickets, users } from "../src/db/schema";
import { signUp } from "../src/domain/accounts.server";
import { newId } from "../src/domain/ids";
import {
	handleGetTicket,
	handleListEvents,
	handlePurchase,
} from "../src/domain/partner.server";
import { purchaseTicket } from "../src/domain/purchases.server";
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

describe("handlePurchase", () => {
	const card = "4000000000000001";
	const buyerEmail = "buyer@example.com";

	async function makeEvent(
		status: "draft" | "published" | "cancelled",
		capacity: number,
	): Promise<string> {
		const [organizer] = await db
			.insert(users)
			.values({
				id: newId("usr"),
				name: "Organizer",
				email: `org-${newId("usr")}@example.com`,
				passwordHash: "x",
				role: "organizer",
			})
			.returning({ id: users.id });
		const id = newId("evt");
		await db.insert(events).values({
			id,
			organizerId: organizer.id,
			name: "Evento",
			location: "Teatro Central",
			capacity,
			priceCents: 10000,
			startsAt: new Date("2027-01-10T00:00:00.000Z"),
			status,
		});
		return id;
	}

	function post(eventId: string, body: string): Promise<Response> {
		return handlePurchase(
			new Request(`http://localhost/api/partner/events/${eventId}/purchases`, {
				method: "POST",
				headers: { "X-Api-Key": "pk_test" },
				body,
			}),
			eventId,
		);
	}

	const valid = JSON.stringify({ buyerEmail, cardNumber: card });
	const rows: [
		string,
		"published" | "draft" | "cancelled" | "full" | "missing",
		string,
		number,
		unknown,
	][] = [
		[
			"valid body on a published event with seats",
			"published",
			valid,
			202,
			{
				ticketId: expect.stringMatching(/^tkt_/),
				code: expect.stringMatching(/^[A-Z0-9]{8}$/),
				status: "pending",
			},
		],
		["body not JSON", "published", "not json", 422, { error: "invalid_request" }],
		[
			"cardNumber as a JSON number",
			"published",
			JSON.stringify({ buyerEmail, cardNumber: 4000000000000001 }),
			422,
			{ error: "invalid_request" },
		],
		[
			"missing buyerEmail",
			"published",
			JSON.stringify({ cardNumber: card }),
			422,
			{ error: "invalid_request" },
		],
		[
			"invalid body on an unknown event (body is checked before the event)",
			"missing",
			JSON.stringify({ cardNumber: "123" }),
			422,
			{ error: "invalid_request" },
		],
		[
			"valid body on an unknown event",
			"missing",
			valid,
			404,
			{ error: "event_not_available" },
		],
		[
			"valid body on a draft event",
			"draft",
			valid,
			404,
			{ error: "event_not_available" },
		],
		[
			"valid body on a cancelled event",
			"cancelled",
			valid,
			404,
			{ error: "event_not_available" },
		],
		["valid body on a full event", "full", valid, 409, { error: "sold_out" }],
	];

	it.each(rows)("%s", async (_name, setup, body, status, expected) => {
		await db
			.insert(partnerKeys)
			.values({ id: newId("pk"), name: "Test", key: "pk_test" });
		let eventId = "evt_missing";
		if (setup === "full") {
			eventId = await makeEvent("published", 1);
			expect((await post(eventId, valid)).status).toBe(202);
		} else if (setup !== "missing") {
			eventId = await makeEvent(setup, 2);
		}

		const response = await post(eventId, body);

		expect(response.status).toBe(status);
		expect(await response.json()).toStrictEqual(expected);
	});

	it("stores a partner ticket with no participant and the sent e-mail", async () => {
		await db
			.insert(partnerKeys)
			.values({ id: newId("pk"), name: "Test", key: "pk_test" });
		const eventId = await makeEvent("published", 2);

		const response = await post(eventId, valid);
		const { ticketId } = (await response.json()) as { ticketId: string };

		const [row] = await db
			.select()
			.from(tickets)
			.where(eq(tickets.id, ticketId));
		expect(row.channel).toBe("partner");
		expect(row.participantId).toBeNull();
		expect(row.buyerEmail).toBe(buyerEmail);
	});
});

describe("handleGetTicket", () => {
	function get(ticketId: string): Promise<Response> {
		return handleGetTicket(
			new Request(`http://localhost/api/partner/tickets/${ticketId}`, {
				headers: { "X-Api-Key": "pk_test" },
			}),
			ticketId,
		);
	}

	it("reads a ticket of either channel with its check-in flag, or answers 404", async () => {
		await db
			.insert(partnerKeys)
			.values({ id: newId("pk"), name: "Test", key: "pk_test" });
		const signed = await signUp({
			name: "Ana",
			email: "ana@example.com",
			password: "12345678",
		});
		if (!signed.ok) throw new Error("sign-up failed");
		const organizerId = newId("usr");
		await db.insert(users).values({
			id: organizerId,
			name: "Organizer",
			email: "org@example.com",
			passwordHash: "x",
			role: "organizer",
		});
		const eventId = newId("evt");
		await db.insert(events).values({
			id: eventId,
			organizerId,
			name: "Evento",
			location: "Teatro Central",
			capacity: 5,
			priceCents: 10000,
			startsAt: new Date("2027-01-10T00:00:00.000Z"),
			status: "published",
		});
		const card = "4000000000000001";
		const storefront = await purchaseTicket({
			eventId,
			cardNumber: card,
			buyer: {
				channel: "storefront",
				participantId: signed.user.id,
				email: "ana@example.com",
			},
		});
		const partner = await purchaseTicket({
			eventId,
			cardNumber: card,
			buyer: { channel: "partner", email: "buyer@example.com" },
		});
		if (!storefront.ok || !partner.ok) throw new Error("purchase failed");
		await db
			.update(tickets)
			.set({ checkedInAt: new Date() })
			.where(eq(tickets.id, partner.ticket.id));

		const first = await get(storefront.ticket.id);
		const second = await get(partner.ticket.id);
		const missing = await get("tkt_missing");

		expect(first.status).toBe(200);
		expect(await first.json()).toStrictEqual({
			ticketId: storefront.ticket.id,
			code: storefront.ticket.code,
			eventId,
			status: "pending",
			checkedIn: false,
		});
		expect(second.status).toBe(200);
		expect(await second.json()).toStrictEqual({
			ticketId: partner.ticket.id,
			code: partner.ticket.code,
			eventId,
			status: "pending",
			checkedIn: true,
		});
		expect(missing.status).toBe(404);
		expect(await missing.json()).toStrictEqual({ error: "ticket_not_found" });
	});
});

describe("concurrency", () => {
	it.each([1, 2, 3])(
		"round %i: 30 simultaneous purchases on capacity 5 give 5 accepted and 25 sold_out",
		async (_round) => {
			await db
				.insert(partnerKeys)
				.values({ id: newId("pk"), name: "Test", key: "pk_test" });
			const [organizer] = await db
				.insert(users)
				.values({
					id: newId("usr"),
					name: "Organizer",
					email: `org-${newId("usr")}@example.com`,
					passwordHash: "x",
					role: "organizer",
				})
				.returning({ id: users.id });
			const eventId = newId("evt");
			await db.insert(events).values({
				id: eventId,
				organizerId: organizer.id,
				name: "Evento",
				location: "Teatro Central",
				capacity: 5,
				priceCents: 10000,
				startsAt: new Date("2027-01-10T00:00:00.000Z"),
				status: "published",
			});

			const responses = await Promise.all(
				Array.from({ length: 30 }, (_, i) =>
					handlePurchase(
						new Request(
							`http://localhost/api/partner/events/${eventId}/purchases`,
							{
								method: "POST",
								headers: { "X-Api-Key": "pk_test" },
								body: JSON.stringify({
									buyerEmail: `buyer${i}@example.com`,
									cardNumber: "4000000000000001",
								}),
							},
						),
						eventId,
					),
				),
			);

			const statuses = responses.map((r) => r.status);
			expect(statuses.filter((s) => s === 202)).toHaveLength(5);
			expect(statuses.filter((s) => s === 409)).toHaveLength(25);
			for (const r of responses.filter((x) => x.status === 409)) {
				expect(await r.json()).toStrictEqual({ error: "sold_out" });
			}
		},
	);
});
