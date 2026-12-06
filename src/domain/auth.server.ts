import { createHash, randomBytes } from "node:crypto";
import { redirect } from "@tanstack/react-router";
import {
	deleteCookie,
	getCookie,
	setCookie,
} from "@tanstack/react-start/server";
import { and, eq, gt } from "drizzle-orm";
import { db } from "../db/client.server";
import { sessions, users } from "../db/schema";
import {
	findUserByEmail,
	type SessionUser,
	type UserRole,
} from "./accounts.server";
import { hashPassword, verifyPassword } from "./passwords.server";

const SESSION_COOKIE = "catraca_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
	return createHash("sha256").update(token).digest("hex");
}

export async function login(
	email: string,
	password: string,
): Promise<
	{ ok: true; user: SessionUser } | { ok: false; error: "invalid_credentials" }
> {
	const found = await findUserByEmail(email);
	if (!found) {
		// Same cost as a real check, so timing does not reveal unknown e-mails.
		await hashPassword(password);
		return { ok: false, error: "invalid_credentials" };
	}
	if (!(await verifyPassword(password, found.passwordHash))) {
		return { ok: false, error: "invalid_credentials" };
	}
	const { passwordHash: _passwordHash, ...user } = found;
	return { ok: true, user };
}

export async function createSession(userId: string): Promise<string> {
	const token = randomBytes(32).toString("base64url");
	await db.insert(sessions).values({
		tokenHash: hashToken(token),
		userId,
		expiresAt: new Date(Date.now() + SESSION_TTL_MS),
	});
	return token;
}

export async function getUserBySessionToken(
	token: string,
): Promise<SessionUser | null> {
	const [row] = await db
		.select({
			id: users.id,
			name: users.name,
			email: users.email,
			role: users.role,
		})
		.from(sessions)
		.innerJoin(users, eq(users.id, sessions.userId))
		.where(
			and(
				eq(sessions.tokenHash, hashToken(token)),
				gt(sessions.expiresAt, new Date()),
			),
		);
	return row ?? null;
}

export async function deleteSession(token: string): Promise<void> {
	await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

export async function getSessionUser(): Promise<SessionUser | null> {
	const token = getCookie(SESSION_COOKIE);
	return token ? getUserBySessionToken(token) : null;
}

export async function startSession(userId: string): Promise<void> {
	const token = await createSession(userId);
	setCookie(SESSION_COOKIE, token, {
		httpOnly: true,
		sameSite: "lax",
		path: "/",
		maxAge: SESSION_TTL_MS / 1000,
	});
}

export async function endSession(): Promise<void> {
	const token = getCookie(SESSION_COOKIE);
	if (token) await deleteSession(token);
	deleteCookie(SESSION_COOKIE, { path: "/" });
}

export function assertRole(
	user: SessionUser | null,
	role: UserRole,
):
	| { ok: true; user: SessionUser }
	| { ok: false; reason: "unauthenticated" | "forbidden" } {
	if (!user) return { ok: false, reason: "unauthenticated" };
	if (user.role !== role) return { ok: false, reason: "forbidden" };
	return { ok: true, user };
}

// Throws a redirect (research.md R7): visitors to /entrar, wrong role to /.
export function enforceRole(
	user: SessionUser | null,
	role: UserRole,
): SessionUser {
	const result = assertRole(user, role);
	if (result.ok) return result.user;
	throw redirect({
		href: result.reason === "unauthenticated" ? "/entrar" : "/",
	});
}

async function requireRole(role: UserRole): Promise<SessionUser> {
	return enforceRole(await getSessionUser(), role);
}

export const requireOrganizer = () => requireRole("organizer");
export const requireParticipant = () => requireRole("participant");
