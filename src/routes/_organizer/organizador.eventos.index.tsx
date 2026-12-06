import { createFileRoute, Link } from "@tanstack/react-router";
import { listMyEventsFn } from "#/domain/events.functions";
import { formatDateTime, formatPrice, statusLabel } from "#/lib/format";

export const Route = createFileRoute("/_organizer/organizador/eventos/")({
	loader: () => listMyEventsFn(),
	component: EventsPage,
});

function EventsPage() {
	const events = Route.useLoaderData();
	return (
		<main>
			<h1>Meus eventos</h1>
			<Link to="/organizador/eventos/novo">Novo evento</Link>
			{events.length === 0 ? (
				<p>Você ainda não tem eventos.</p>
			) : (
				<ul>
					{events.map((event) => (
						<li key={event.id}>
							<Link
								to="/organizador/eventos/$eventId"
								params={{ eventId: event.id }}
							>
								{event.name}
							</Link>{" "}
							<span>{formatDateTime(new Date(event.startsAt))}</span>{" "}
							<span>{event.location}</span> <span>{event.capacity}</span>{" "}
							<span>{formatPrice(event.priceCents)}</span>{" "}
							<span>{statusLabel(event.status)}</span>
						</li>
					))}
				</ul>
			)}
		</main>
	);
}
