import { createFileRoute, notFound } from "@tanstack/react-router";

export const Route = createFileRoute("/_organizer/organizador/eventos/$eventId")({
	loader: () => {
		throw notFound();
	},
	notFoundComponent: EventNotFound,
	component: EventManagementPage,
});

function EventNotFound() {
	return (
		<main>
			<h1>Evento não encontrado</h1>
		</main>
	);
}

function EventManagementPage() {
	return (
		<main>
			<h1>Evento</h1>
		</main>
	);
}
