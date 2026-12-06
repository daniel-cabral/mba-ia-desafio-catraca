import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { organizerMiddleware } from "./auth.functions";
import { createEvent, listOrganizerEvents } from "./events.server";

export const listMyEventsFn = createServerFn({ method: "GET" })
	.middleware([organizerMiddleware])
	.handler(async ({ context }) => listOrganizerEvents(context.user.id));

export const createEventFn = createServerFn({ method: "POST" })
	.middleware([organizerMiddleware])
	.validator(
		z.object({
			name: z.string(),
			startsAt: z.string(),
			location: z.string(),
			capacity: z.string(),
			price: z.string(),
		}),
	)
	.handler(async ({ data, context }) => {
		const result = await createEvent(context.user.id, data);
		if (!result.ok) return result;
		throw redirect({ href: `/organizador/eventos/${result.event.id}` });
	});
