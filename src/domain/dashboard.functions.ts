import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { organizerMiddleware } from "./auth.functions";
import { getEventDashboard } from "./dashboard.server";
import { requireEventOwner } from "./events.server";

export const getEventDashboardFn = createServerFn({ method: "GET" })
	.middleware([organizerMiddleware])
	.validator(z.object({ eventId: z.string() }))
	.handler(async ({ data, context }) =>
		getEventDashboard(await requireEventOwner(context.user, data.eventId)),
	);
