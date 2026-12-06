import { redirect } from "@tanstack/react-router";
import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signUp } from "./accounts.server";
import {
	endSession,
	getSessionUser,
	login,
	requireOrganizer,
	requireParticipant,
	startSession,
} from "./auth.server";

// Only same-origin absolute paths are accepted as a post-login target (research.md R7).
export function sanitizeRedirect(url: unknown): string {
	if (
		typeof url !== "string" ||
		!url.startsWith("/") ||
		url.startsWith("//") ||
		url.startsWith("/\\")
	) {
		return "/";
	}
	return url;
}

export const getCurrentUserFn = createServerFn({ method: "GET" }).handler(
	async () => getSessionUser(),
);

export const signUpFn = createServerFn({ method: "POST" })
	.validator(
		z.object({ name: z.string(), email: z.string(), password: z.string() }),
	)
	.handler(async ({ data }) => {
		const result = await signUp(data);
		if (!result.ok) return { ok: false as const, error: result.error };
		await startSession(result.user.id);
		throw redirect({ href: "/" });
	});

export const loginFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			email: z.string(),
			password: z.string(),
			redirect: z.string().optional(),
		}),
	)
	.handler(async ({ data }) => {
		const result = await login(data.email, data.password);
		if (!result.ok) return { ok: false as const, error: result.error };
		await startSession(result.user.id);
		throw redirect({ href: sanitizeRedirect(data.redirect) });
	});

export const logoutFn = createServerFn({ method: "POST" }).handler(async () => {
	await endSession();
	throw redirect({ href: "/" });
});

// Route guards only protect the UI: every server function of a role-bound
// feature must attach one of these (research.md R7).
export const organizerMiddleware = createMiddleware({
	type: "function",
}).server(async ({ next }) =>
	next({ context: { user: await requireOrganizer() } }),
);

export const participantMiddleware = createMiddleware({
	type: "function",
}).server(async ({ next }) =>
	next({ context: { user: await requireParticipant() } }),
);
