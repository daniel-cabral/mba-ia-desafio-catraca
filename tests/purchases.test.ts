import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { events, tickets, users } from "../src/db/schema";
import { signUp } from "../src/domain/accounts.server";
import { newId } from "../src/domain/ids";
import { listEventsOnSale } from "../src/domain/purchases.server";

async function makeUser(
	email: string,
	role: "participant" | "organizer",
): Promise<string> {
	const result = await signUp({ name: "User", email, password: "12345678" });
	if (!result.ok) throw new Error("sign-up failed");
	await db.update(users).set({ role }).where(eq(users.id, result.user.id));
	return result.user.id;
}

async function makeEvent(
	organizerId: string,
	input: {
		status: "draft" | "published" | "cancelled";
		capacity: number;
		priceCents: number;
		startsInDays?: number;
	},
): Promise<string> {
	const id = newId("evt");
	await db.insert(events).values({
		id,
		organizerId,
		name: `Evento ${id}`,
		startsAt: new Date(Date.now() + (input.startsInDays ?? 1) * 86_400_000),
		location: "Teatro Central",
		capacity: input.capacity,
		priceCents: input.priceCents,
		status: input.status,
	});
	return id;
}

describe("listEventsOnSale", () => {
	it("lists only published events with their free seats, ordered by start", async () => {
		const organizerId = await makeUser("org@example.com", "organizer");
		await makeEvent(organizerId, {
			status: "draft",
			capacity: 5,
			priceCents: 1000,
		});
		await makeEvent(organizerId, {
			status: "cancelled",
			capacity: 5,
			priceCents: 1000,
		});
		const later = await makeEvent(organizerId, {
			status: "published",
			capacity: 8,
			priceCents: 2000,
			startsInDays: 5,
		});
		const withTickets = await makeEvent(organizerId, {
			status: "published",
			capacity: 3,
			priceCents: 5000,
			startsInDays: 2,
		});
		const statuses = [
			"pending",
			"confirmed",
			"declined",
			"cancelled",
			"refunded",
		] as const;
		await db.insert(tickets).values(
			statuses.map((status, index) => ({
				id: `tkt_${index}`,
				eventId: withTickets,
				code: `CODE-${index}`,
				channel: "partner" as const,
				participantId: null,
				buyerEmail: "buyer@example.com",
				priceCents: 5000,
				status,
			})),
		);

		const result = await listEventsOnSale();

		expect(result.map((item) => item.id)).toEqual([withTickets, later]);
		expect(result[0]).toMatchObject({ priceCents: 5000, availableSeats: 1 });
		expect(result[1]).toMatchObject({ priceCents: 2000, availableSeats: 8 });
	});
});
