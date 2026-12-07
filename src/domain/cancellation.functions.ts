import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { organizerMiddleware } from "./auth.functions";
import { cancelEvent } from "./cancellation.server";
import { requireEventOwner } from "./events.server";

export const cancelEventFn = createServerFn({ method: "POST" })
	.middleware([organizerMiddleware])
	.validator(z.object({ eventId: z.string() }))
	.handler(async ({ data, context }) => {
		await requireEventOwner(context.user, data.eventId);
		const result = await cancelEvent(context.user.id, data.eventId);
		if (!result.ok && result.error === "not_found") throw notFound();
		return result;
	});
