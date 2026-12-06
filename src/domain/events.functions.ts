import { notFound, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { organizerMiddleware } from "./auth.functions";
import {
	createEvent,
	listOrganizerEvents,
	publishEvent,
	requireEventOwner,
	updateEvent,
} from "./events.server";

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

export const getMyEventFn = createServerFn({ method: "GET" })
	.middleware([organizerMiddleware])
	.validator(z.object({ eventId: z.string() }))
	.handler(async ({ data, context }) =>
		requireEventOwner(context.user, data.eventId),
	);

export const updateEventFn = createServerFn({ method: "POST" })
	.middleware([organizerMiddleware])
	.validator(
		z.object({
			eventId: z.string(),
			name: z.string(),
			startsAt: z.string(),
			location: z.string(),
			capacity: z.string(),
			price: z.string(),
		}),
	)
	.handler(async ({ data, context }) => {
		const { eventId, ...input } = data;
		const result = await updateEvent(context.user.id, eventId, input);
		if (!result.ok && result.error === "not_found") throw notFound();
		return result;
	});

export const publishEventFn = createServerFn({ method: "POST" })
	.middleware([organizerMiddleware])
	.validator(z.object({ eventId: z.string() }))
	.handler(async ({ data, context }) => {
		const result = await publishEvent(context.user.id, data.eventId);
		if (!result.ok && result.error === "not_found") throw notFound();
		return result;
	});
