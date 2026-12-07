import { eq } from "drizzle-orm";
import { db } from "../src/db/client.server";
import { users } from "../src/db/schema";
import { createEvent, publishEvent } from "../src/domain/events.server";

function requireBaseUrl(): string {
	const value = process.env.LOAD_BASE_URL;
	if (!value) throw new Error("LOAD_BASE_URL is required, e.g. http://app:3000");
	return value;
}

const BASE_URL = requireBaseUrl();
const PARTNER_KEY = "pk_test_catraca_parceiro";
const ORGANIZER_EMAIL = "organizador.a@catraca.test";
const CARD_NUMBER = "4000000000000001";
const REQUEST_TIMEOUT_MS = 30_000;
const OVERALL_LIMIT_MS = 60_000;
const POLL_INTERVAL_MS = 250;
const CONFIRM_LIMIT_MS = 5_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const BRASILIA_OFFSET_MS = 3 * 60 * 60 * 1000;

type Attempt = {
	status: number | "error";
	ticketId: string | null;
	acceptedAt: number;
};

function isAccepted(
	attempt: Attempt,
): attempt is Attempt & { ticketId: string } {
	return attempt.status === 202 && attempt.ticketId !== null;
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

async function createPublishedEvent(
	organizerId: string,
	name: string,
	capacity: number,
): Promise<string> {
	const startsAt = new Date(Date.now() + 30 * DAY_MS - BRASILIA_OFFSET_MS)
		.toISOString()
		.slice(0, 16);
	const created = await createEvent(organizerId, {
		name,
		startsAt,
		location: "Carga",
		capacity: String(capacity),
		price: "10,00",
	});
	if (!created.ok)
		throw new Error(`createEvent failed for ${name}: ${JSON.stringify(created.fields)}`);
	const published = await publishEvent(organizerId, created.event.id);
	if (!published.ok)
		throw new Error(`publishEvent failed for ${name}: ${published.error}`);
	return published.event.id;
}

async function purchase(eventId: string, buyerIndex: number): Promise<Attempt> {
	try {
		const response = await fetch(
			`${BASE_URL}/api/partner/events/${eventId}/purchases`,
			{
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-api-key": PARTNER_KEY,
				},
				body: JSON.stringify({
					buyerEmail: `carga.${buyerIndex}.${eventId}@catraca.test`,
					cardNumber: CARD_NUMBER,
				}),
				signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
			},
		);
		const acceptedAt = Date.now();
		const text = await response.text();
		if (response.status !== 202)
			return { status: response.status, ticketId: null, acceptedAt };
		const body = JSON.parse(text) as { ticketId: string };
		return { status: 202, ticketId: body.ticketId, acceptedAt };
	} catch {
		return { status: "error", ticketId: null, acceptedAt: Date.now() };
	}
}

async function confirmationDelay(
	ticketId: string,
	acceptedAt: number,
): Promise<number | null> {
	for (;;) {
		const response = await fetch(`${BASE_URL}/api/partner/tickets/${ticketId}`, {
			headers: { "x-api-key": PARTNER_KEY },
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
		});
		if (!response.ok) return null;
		const { status } = (await response.json()) as { status: string };
		const elapsed = Date.now() - acceptedAt;
		if (status === "confirmed")
			return elapsed <= CONFIRM_LIMIT_MS ? elapsed : null;
		if (elapsed > CONFIRM_LIMIT_MS) return null;
		await sleep(POLL_INTERVAL_MS);
	}
}

async function burstRound(organizerId: string, round: number): Promise<boolean> {
	const eventId = await createPublishedEvent(
		organizerId,
		`Carga rajada ${round}`,
		5,
	);
	const attempts = await Promise.all(
		Array.from({ length: 200 }, (_, index) => purchase(eventId, index)),
	);
	const accepted = attempts.filter((a) => a.status === 202).length;
	const soldOut = attempts.filter((a) => a.status === 409).length;
	const passed = accepted === 5 && soldOut === 195;
	console.log(
		`burst ${round}: 202=${accepted} 409=${soldOut} other=${attempts.length - accepted - soldOut} ${passed ? "PASS" : "FAIL"}`,
	);
	return passed;
}

async function spreadRound(organizerId: string): Promise<boolean> {
	const eventIds: string[] = [];
	for (let index = 1; index <= 10; index++)
		eventIds.push(
			await createPublishedEvent(organizerId, `Carga espalhada ${index}`, 20),
		);
	const perEvent = await Promise.all(
		eventIds.map((eventId) =>
			Promise.all(
				Array.from({ length: 50 }, (_, index) => purchase(eventId, index)),
			),
		),
	);
	const results = await Promise.all(
		perEvent.map(async (attempts, index) => {
			const accepted = attempts.filter(isAccepted);
			const soldOut = attempts.filter((a) => a.status === 409).length;
			const delays = await Promise.all(
				accepted.map((a) =>
					confirmationDelay(a.ticketId, a.acceptedAt).catch(() => null),
				),
			);
			const confirmed = delays.filter((d): d is number => d !== null);
			const passed =
				accepted.length === 20 && soldOut === 30 && confirmed.length === 20;
			const slowest = confirmed.length > 0 ? Math.max(...confirmed) : 0;
			console.log(
				`spread ${index + 1}: 202=${accepted.length} 409=${soldOut} confirmed=${confirmed.length}/${accepted.length} slowest=${slowest} ms ${passed ? "PASS" : "FAIL"}`,
			);
			return passed;
		}),
	);
	return results.every(Boolean);
}

async function main(): Promise<boolean> {
	const [organizer] = await db
		.select({ id: users.id })
		.from(users)
		.where(eq(users.email, ORGANIZER_EMAIL))
		.limit(1);
	if (!organizer) throw new Error(`seeded organizer not found: ${ORGANIZER_EMAIL}`);
	const results: boolean[] = [];
	for (let round = 1; round <= 5; round++)
		results.push(await burstRound(organizer.id, round));
	results.push(await spreadRound(organizer.id));
	return results.every(Boolean);
}

const deadline = setTimeout(() => {
	console.error("FAIL: overall limit of 60 s exceeded");
	process.exit(1);
}, OVERALL_LIMIT_MS);

try {
	const passed = await main();
	clearTimeout(deadline);
	process.exit(passed ? 0 : 1);
} catch (error) {
	clearTimeout(deadline);
	console.error(error);
	process.exit(1);
}
