import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../src/db/client.server";
import { users } from "../src/db/schema";
import { signUp } from "../src/domain/accounts.server";
import { verifyPassword } from "../src/domain/passwords.server";

describe("signUp", () => {
	it("valid sign-up stores a participant with a lowercased e-mail and a hashed password", async () => {
		const result = await signUp({
			name: "Ana Souza",
			email: "  Ana.Souza@Example.COM ",
			password: "senha-segura",
		});

		expect(result).toEqual({
			ok: true,
			user: {
				id: expect.stringMatching(/^usr_/),
				name: "Ana Souza",
				email: "ana.souza@example.com",
				role: "participant",
			},
		});
		const [row] = await db
			.select()
			.from(users)
			.where(eq(users.email, "ana.souza@example.com"));
		expect(row.role).toBe("participant");
		expect(row.passwordHash).not.toBe("senha-segura");
		expect(await verifyPassword("senha-segura", row.passwordHash)).toBe(true);
		expect(await verifyPassword("outra-senha", row.passwordHash)).toBe(false);
	});

	it.each([
		["malformed e-mail", { name: "Ana", email: "ana-sem-arroba", password: "12345678" }],
		["empty name", { name: "", email: "ana@example.com", password: "12345678" }],
		["7-character password", { name: "Ana", email: "ana@example.com", password: "1234567" }],
	])("rejects %s as invalid_input", async (_label, input) => {
		expect(await signUp(input)).toEqual({ ok: false, error: "invalid_input" });
		expect(await db.select().from(users)).toHaveLength(0);
	});

	it("rejects a duplicate e-mail that differs only by case", async () => {
		await signUp({ name: "Ana", email: "ana@example.com", password: "12345678" });

		const result = await signUp({
			name: "Outra Ana",
			email: "ANA@Example.com",
			password: "87654321",
		});

		expect(result).toEqual({ ok: false, error: "email_taken" });
		expect(await db.select().from(users)).toHaveLength(1);
	});
});
