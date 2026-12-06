import { eq } from "drizzle-orm";
import { isRedirect } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { sessions } from "../src/db/schema";
import { signUp } from "../src/domain/accounts.server";
import {
	assertRole,
	createSession,
	deleteSession,
	enforceRole,
	getUserBySessionToken,
	login,
} from "../src/domain/auth.server";
import { sanitizeRedirect } from "../src/domain/auth.functions";

async function createAna() {
	const result = await signUp({
		name: "Ana",
		email: "ana@example.com",
		password: "senha-segura",
	});
	if (!result.ok) throw new Error("sign-up failed");
	return result.user;
}

describe("login and sessions", () => {
	it("login workflow: login, session token, lookup, logout", async () => {
		const ana = await createAna();

		const result = await login("ana@example.com", "senha-segura");
		expect(result).toEqual({ ok: true, user: ana });

		const token = await createSession(ana.id);
		expect(await getUserBySessionToken(token)).toEqual(ana);
		const [row] = await db.select().from(sessions);
		expect(row.tokenHash).not.toBe(token);

		await deleteSession(token);
		expect(await getUserBySessionToken(token)).toBeNull();
	});

	it("an expired session resolves to null", async () => {
		const ana = await createAna();
		const token = await createSession(ana.id);

		await db
			.update(sessions)
			.set({ expiresAt: new Date(Date.now() - 1000) })
			.where(eq(sessions.userId, ana.id));

		expect(await getUserBySessionToken(token)).toBeNull();
	});

	it.each([
		["wrong password", "ana@example.com", "senha-errada"],
		["unknown e-mail", "ninguem@example.com", "senha-segura"],
	])("%s gives the same failure result", async (_label, email, password) => {
		await createAna();

		expect(await login(email, password)).toEqual({
			ok: false,
			error: "invalid_credentials",
		});
	});
});

describe("role guard", () => {
	const participant = {
		id: "p",
		name: "Pia",
		email: "p@example.com",
		role: "participant",
	} as const;
	const organizer = {
		id: "o",
		name: "Ola",
		email: "o@example.com",
		role: "organizer",
	} as const;

	it.each([
		["no user", null, { ok: false, reason: "unauthenticated" }],
		["a participant", participant, { ok: false, reason: "forbidden" }],
		["an organizer", organizer, { ok: true, user: organizer }],
	] as const)("organizer role with %s", (_label, user, expected) => {
		expect(assertRole(user, "organizer")).toEqual(expected);
	});
});

describe("role enforcement", () => {
	const participant = {
		id: "p",
		name: "Pia",
		email: "p@example.com",
		role: "participant",
	} as const;

	it.each([
		["no user", null, "/entrar"],
		["a participant", participant, "/"],
	] as const)("organizer role with %s throws a redirect", (_label, user, href) => {
		let thrown: unknown;
		try {
			enforceRole(user, "organizer");
		} catch (error) {
			thrown = error;
		}
		expect(isRedirect(thrown)).toBe(true);
		expect((thrown as { options: { href: string } }).options.href).toBe(href);
	});
});

describe("sanitizeRedirect", () => {
	it.each([
		["/organizador", "/organizador"],
		["//evil.com", "/"],
		["/\\evil.com", "/"],
		["https://evil.com", "/"],
		[undefined, "/"],
		["", "/"],
	])("%j becomes %j", (input, expected) => {
		expect(sanitizeRedirect(input)).toBe(expected);
	});
});
