import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { participantMiddleware } from "./auth.functions";
import {
	listEventsOnSale,
	listMyTickets,
	purchaseTicket,
} from "./purchases.server";

export const listEventsOnSaleFn = createServerFn({ method: "GET" }).handler(
	async () => listEventsOnSale(),
);

export const purchaseTicketFn = createServerFn({ method: "POST" })
	.middleware([participantMiddleware])
	.validator(z.object({ eventId: z.string(), cardNumber: z.string() }))
	.handler(async ({ data, context }) => {
		const result = await purchaseTicket({
			eventId: data.eventId,
			cardNumber: data.cardNumber,
			buyer: {
				channel: "storefront",
				participantId: context.user.id,
				email: context.user.email,
			},
		});
		if (!result.ok) return result;
		throw redirect({ href: "/meus-ingressos" });
	});

export const listMyTicketsFn = createServerFn({ method: "GET" })
	.middleware([participantMiddleware])
	.handler(async ({ context }) => listMyTickets(context.user.id));
