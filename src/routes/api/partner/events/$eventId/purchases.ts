import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/partner/events/$eventId/purchases")({
	server: {
		handlers: {
			POST: async ({ request, params }) => {
				const { handlePurchase } = await import("#/domain/partner.server");
				return handlePurchase(request, params.eventId);
			},
		},
	},
});
