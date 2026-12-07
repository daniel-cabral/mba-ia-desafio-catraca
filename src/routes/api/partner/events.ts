import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/partner/events")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const { handleListEvents } = await import("#/domain/partner.server");
				return handleListEvents(request);
			},
		},
	},
});
