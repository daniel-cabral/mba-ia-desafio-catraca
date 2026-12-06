import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_organizer/organizador/eventos/novo")({
	component: NewEventPage,
});

function NewEventPage() {
	return (
		<main>
			<h1>Novo evento</h1>
		</main>
	);
}
