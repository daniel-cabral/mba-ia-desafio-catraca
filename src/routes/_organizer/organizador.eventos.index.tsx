import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_organizer/organizador/eventos/")({
	component: EventsPage,
});

function EventsPage() {
	return (
		<main>
			<h1>Meus eventos</h1>
		</main>
	);
}
