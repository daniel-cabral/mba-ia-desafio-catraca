import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { events, users } from "../src/db/schema";
import { signUp } from "../src/domain/accounts.server";
import {
	createEvent,
	type EventInput,
	listOrganizerEvents,
	parseEventInput,
} from "../src/domain/events.server";

const now = new Date("2026-06-01T12:00:00.000Z");

const valid: EventInput = {
	name: "Show de Jazz",
	startsAt: "2030-05-10T20:00",
	location: "Teatro Central",
	capacity: "100",
	price: "49,90",
};

describe("parseEventInput", () => {
	it.each([
		["empty name", { name: "" }, { name: "required" }],
		["spaces-only name", { name: "   " }, { name: "required" }],
		["empty location", { location: "" }, { location: "required" }],
		["capacity 0", { capacity: "0" }, { capacity: "invalid" }],
		["capacity 1.5", { capacity: "1.5" }, { capacity: "invalid" }],
		["capacity abc", { capacity: "abc" }, { capacity: "invalid" }],
		["price 0", { price: "0" }, { price: "invalid" }],
		["price -5", { price: "-5" }, { price: "invalid" }],
		["price 1.000,00", { price: "1.000,00" }, { price: "invalid" }],
		["price 10,999", { price: "10,999" }, { price: "invalid" }],
		["empty start", { startsAt: "" }, { startsAt: "required" }],
		["past start", { startsAt: "2020-01-01T10:00" }, { startsAt: "not_future" }],
		["start equal to now", { startsAt: "2026-06-01T09:00" }, { startsAt: "not_future" }],
	] as const)("rejects %s", (_label, override, fields) => {
		expect(parseEventInput({ ...valid, ...override }, now)).toEqual({
			ok: false,
			error: "invalid_input",
			fields,
		});
	});

	it("reports all five invalid fields at once", () => {
		const result = parseEventInput(
			{ name: "", startsAt: "", location: " ", capacity: "0", price: "0" },
			now,
		);

		expect(result).toEqual({
			ok: false,
			error: "invalid_input",
			fields: {
				name: "required",
				startsAt: "required",
				location: "required",
				capacity: "invalid",
				price: "invalid",
			},
		});
	});

	it.each([
		["50", 5000],
		["12.5", 1250],
		["49,9", 4990],
		["49,90", 4990],
	])("parses price %s as %i cents", (price, cents) => {
		const result = parseEventInput({ ...valid, price }, now);

		expect(result).toMatchObject({ ok: true, value: { priceCents: cents } });
	});

	it("reads the start as Brasilia time and trims name and location", () => {
		const result = parseEventInput(
			{ ...valid, name: "  Show  ", location: " Teatro " },
			now,
		);

		expect(result).toEqual({
			ok: true,
			value: {
				name: "Show",
				startsAt: new Date("2030-05-10T23:00:00.000Z"),
				location: "Teatro",
				capacity: 100,
				priceCents: 4990,
			},
		});
	});
});

describe("createEvent", () => {
	async function makeOrganizer(email: string): Promise<string> {
		const result = await signUp({ name: "Org", email, password: "12345678" });
		if (!result.ok) throw new Error("sign-up failed");
		await db.update(users).set({ role: "organizer" }).where(eq(users.id, result.user.id));
		return result.user.id;
	}

	it("creates a draft owned by the organizer, lists it, and writes nothing on invalid input", async () => {
		const organizerId = await makeOrganizer("a@example.com");

		const created = await createEvent(organizerId, valid);

		expect(created).toMatchObject({
			ok: true,
			event: { status: "draft", organizerId, name: "Show de Jazz", priceCents: 4990 },
		});
		expect(await listOrganizerEvents(organizerId)).toEqual([
			(created as { event: unknown }).event,
		]);

		const invalid = await createEvent(organizerId, { ...valid, name: "" });

		expect(invalid).toEqual({
			ok: false,
			error: "invalid_input",
			fields: { name: "required" },
		});
		expect(await db.select().from(events)).toHaveLength(1);
	});
});
