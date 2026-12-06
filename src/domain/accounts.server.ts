import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client.server";
import { users } from "../db/schema";
import { newId } from "./ids";
import { hashPassword } from "./passwords.server";

export type UserRole = "participant" | "organizer";
export type SessionUser = {
	id: string;
	name: string;
	email: string;
	role: UserRole;
};

const signUpSchema = z.object({
	name: z.string().trim().min(1),
	email: z.string().trim().toLowerCase().pipe(z.email()),
	password: z.string().min(8),
});

export function normalizeEmail(email: string): string {
	return email.trim().toLowerCase();
}

export async function signUp(input: {
	name: string;
	email: string;
	password: string;
}): Promise<
	| { ok: true; user: SessionUser }
	| { ok: false; error: "invalid_input" | "email_taken" }
> {
	const parsed = signUpSchema.safeParse(input);
	if (!parsed.success) return { ok: false, error: "invalid_input" };
	const { name, email, password } = parsed.data;

	const [row] = await db
		.insert(users)
		.values({
			id: newId("usr"),
			name,
			email,
			passwordHash: await hashPassword(password),
			role: "participant",
		})
		.onConflictDoNothing({ target: users.email })
		.returning({
			id: users.id,
			name: users.name,
			email: users.email,
			role: users.role,
		});
	if (!row) return { ok: false, error: "email_taken" };
	return { ok: true, user: row };
}

export async function findUserByEmail(
	email: string,
): Promise<(SessionUser & { passwordHash: string }) | null> {
	const [row] = await db
		.select({
			id: users.id,
			name: users.name,
			email: users.email,
			role: users.role,
			passwordHash: users.passwordHash,
		})
		.from(users)
		.where(eq(users.email, normalizeEmail(email)));
	return row ?? null;
}
