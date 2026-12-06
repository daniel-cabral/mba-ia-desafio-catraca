import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { sessions } from "../src/db/schema";
import { signUp } from "../src/domain/accounts.server";
import {
	createSession,
	deleteSession,
	getUserBySessionToken,
	login,
} from "../src/domain/auth.server";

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
