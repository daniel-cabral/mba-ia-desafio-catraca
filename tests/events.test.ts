import { isNotFound } from "@tanstack/react-router";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { events, tickets, users } from "../src/db/schema";
import { signUp } from "../src/domain/accounts.server";
import {
	createEvent,
	type EventInput,
	getOwnedEvent,
	listOrganizerEvents,
	parseEventInput,
	publishEvent,
	requireEventOwner,
	updateEvent,
} from "../src/domain/events.server";

const now = new Date("2026-06-01T12:00:00.000Z");

const valid: EventInput = {
	name: "Show de Jazz",
	startsAt: "2030-05-10T20:00",
	location: "Teatro Central",
	capacity: "100",
	price: "49,90",
};

async function makeOrganizer(email: string): Promise<string> {
	const result = await signUp({ name: "Org", email, password: "12345678" });
	if (!result.ok) throw new Error("sign-up failed");
	await db.update(users).set({ role: "organizer" }).where(eq(users.id, result.user.id));
	return result.user.id;
}

describe("parseEventInput", () => {
	it.each([
		["empty name", { name: "" }, { name: "required" }],
		["spaces-only name", { name: "   " }, { name: "required" }],
		["empty location", { location: "" }, { location: "required" }],
		["capacity 0", { capacity: "0" }, { capacity: "invalid" }],
		["capacity 1.5", { capacity: "1.5" }, { capacity: "invalid" }],
		["capacity abc", { capacity: "abc" }, { capacity: "invalid" }],
		["capacity above int max", { capacity: "2147483648" }, { capacity: "invalid" }],
		["price 0", { price: "0" }, { price: "invalid" }],
		["price -5", { price: "-5" }, { price: "invalid" }],
		["price 1.000,00", { price: "1.000,00" }, { price: "invalid" }],
		["price 10,999", { price: "10,999" }, { price: "invalid" }],
		["price above int max", { price: "21474837" }, { price: "invalid" }],
		["empty start", { startsAt: "" }, { startsAt: "required" }],
		["malformed start", { startsAt: "abc" }, { startsAt: "invalid" }],
		["brazilian date format", { startsAt: "10/05/2030 20:00" }, { startsAt: "invalid" }],
		["impossible date", { startsAt: "2030-02-31T20:00" }, { startsAt: "invalid" }],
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

		await createEvent(organizerId, { ...valid, name: "Último", startsAt: "2030-06-01T20:00" });
		await createEvent(organizerId, { ...valid, name: "Primeiro", startsAt: "2030-04-01T20:00" });
		expect((await listOrganizerEvents(organizerId)).map((event) => event.name)).toEqual([
			"Primeiro",
			"Show de Jazz",
			"Último",
		]);

		const invalid = await createEvent(organizerId, { ...valid, name: "" });

		expect(invalid).toEqual({
			ok: false,
			error: "invalid_input",
			fields: { name: "required" },
		});
		expect(await db.select().from(events)).toHaveLength(3);
	});
});

describe("publishEvent and updateEvent", () => {
	async function readEvent(eventId: string) {
		const [row] = await db.select().from(events).where(eq(events.id, eventId));
		return row;
	}

	it("edits keep the status, a rejected edit changes nothing, and publish is idempotent", async () => {
		const organizerId = await makeOrganizer("a@example.com");
		const created = await createEvent(organizerId, valid);
		if (!created.ok) throw new Error("create failed");
		const eventId = created.event.id;

		const moved = await updateEvent(organizerId, eventId, {
			...valid,
			location: "Praça Nova",
		});
		expect(moved).toMatchObject({
			ok: true,
			event: { location: "Praça Nova", status: "draft" },
		});

		const before = await readEvent(eventId);
		const past = await updateEvent(organizerId, eventId, {
			...valid,
			startsAt: "2020-01-01T10:00",
		});
		expect(past).toEqual({
			ok: false,
			error: "invalid_input",
			fields: { startsAt: "not_future" },
		});
		expect(await readEvent(eventId)).toEqual(before);

		expect(await publishEvent(organizerId, eventId)).toMatchObject({
			ok: true,
			event: { status: "published" },
		});
		expect(await publishEvent(organizerId, eventId)).toMatchObject({
			ok: true,
			event: { status: "published" },
		});

		const repriced = await updateEvent(organizerId, eventId, {
			...valid,
			location: "Praça Nova",
			price: "60",
		});
		expect(repriced).toMatchObject({
			ok: true,
			event: { priceCents: 6000, status: "published" },
		});
	});

	it("refuses to edit or publish a cancelled event and leaves the row unchanged", async () => {
		const organizerId = await makeOrganizer("a@example.com");
		const created = await createEvent(organizerId, valid);
		if (!created.ok) throw new Error("create failed");
		const eventId = created.event.id;
		await db.update(events).set({ status: "cancelled" }).where(eq(events.id, eventId));
		const before = await readEvent(eventId);

		const edited = await updateEvent(organizerId, eventId, { ...valid, name: "Outro" });
		const published = await publishEvent(organizerId, eventId);

		expect(edited).toEqual({ ok: false, error: "event_cancelled" });
		expect(published).toEqual({ ok: false, error: "event_cancelled" });
		expect(await readEvent(eventId)).toEqual(before);
	});
});

describe("capacity versus occupied seats", () => {
	it.each([
		[2, { ok: false, error: "capacity_below_occupied", occupied: 3 }],
		[3, { ok: true }],
		[20, { ok: true }],
	] as const)("edit to capacity %i", async (capacity, expected) => {
		const organizerId = await makeOrganizer("a@example.com");
		const created = await createEvent(organizerId, valid);
		if (!created.ok) throw new Error("create failed");
		const eventId = created.event.id;
		const statuses = [
			"pending",
			"pending",
			"confirmed",
			"declined",
			"cancelled",
			"refunded",
		] as const;
		await db.insert(tickets).values(
			statuses.map((status, index) => ({
				id: `tkt_${index}`,
				eventId,
				code: `CODE-${index}`,
				channel: "partner" as const,
				participantId: null,
				buyerEmail: "buyer@example.com",
				priceCents: 4990,
				status,
			})),
		);

		const result = await updateEvent(organizerId, eventId, {
			...valid,
			capacity: String(capacity),
		});

		expect(result).toMatchObject(expected);
		const [row] = await db.select().from(events).where(eq(events.id, eventId));
		expect(row.capacity).toBe(expected.ok ? capacity : 100);
	});
});

describe("ownership", () => {
	it("organizer B neither sees nor changes organizer A's event, and a missing event looks the same", async () => {
		const organizerA = await makeOrganizer("a@example.com");
		const organizerB = await makeOrganizer("b@example.com");
		const createdA = await createEvent(organizerA, valid);
		const createdB = await createEvent(organizerB, { ...valid, name: "Festa de B" });
		if (!createdA.ok || !createdB.ok) throw new Error("create failed");
		const idOfA = createdA.event.id;
		const [rowBefore] = await db.select().from(events).where(eq(events.id, idOfA));

		const listed = await listOrganizerEvents(organizerB);

		expect(listed.map((event) => event.id)).toEqual([createdB.event.id]);
		expect(await getOwnedEvent(organizerB, idOfA)).toBeNull();
		expect(await getOwnedEvent(organizerB, "evt_missing")).toBeNull();
		expect(await updateEvent(organizerB, idOfA, { ...valid, name: "Invadido" })).toEqual({
			ok: false,
			error: "not_found",
		});
		expect(await publishEvent(organizerB, idOfA)).toEqual({ ok: false, error: "not_found" });
		const [rowAfter] = await db.select().from(events).where(eq(events.id, idOfA));
		expect(rowAfter).toEqual(rowBefore);

		const userB = { id: organizerB, name: "Org", email: "b@example.com", role: "organizer" as const };
		const thrown = await requireEventOwner(userB, idOfA).catch((error: unknown) => error);
		expect(isNotFound(thrown)).toBe(true);
	});
});
