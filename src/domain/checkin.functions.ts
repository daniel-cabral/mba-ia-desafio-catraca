import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { organizerMiddleware } from "./auth.functions";
import { checkIn } from "./checkin.server";
import { requireEventOwner } from "./events.server";

export const checkInFn = createServerFn({ method: "POST" })
	.middleware([organizerMiddleware])
	.validator(z.object({ eventId: z.string(), code: z.string() }))
	.handler(async ({ data, context }) => {
		await requireEventOwner(context.user, data.eventId);
		const result = await checkIn(
			data.eventId,
			data.code.trim().toUpperCase(),
		);
		return { result };
	});
