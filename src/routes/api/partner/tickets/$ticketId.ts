import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/partner/tickets/$ticketId")({
	server: {
		handlers: {
			GET: async ({ request, params }) => {
				const { handleGetTicket } = await import("#/domain/partner.server");
				return handleGetTicket(request, params.ticketId);
			},
		},
	},
});
