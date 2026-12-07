import { createFileRoute, Link } from "@tanstack/react-router";
import { listEventsOnSaleFn } from "#/domain/purchases.functions";
import { formatDateTime, formatPrice } from "#/lib/format";

export const Route = createFileRoute("/")({
	loader: () => listEventsOnSaleFn(),
	component: Home,
});

function Home() {
	const { user } = Route.useRouteContext();
	const events = Route.useLoaderData();
	return (
		<main>
			<h1>Catraca</h1>
			{user && <p>Olá, {user.name}</p>}
			{events.length === 0 ? (
				<p>Nenhum evento à venda no momento.</p>
			) : (
				<ul>
					{events.map((event) => (
						<li
							key={event.id}
							data-testid="storefront-event"
							data-event-id={event.id}
						>
							<h2>{event.name}</h2>
							<span>{formatDateTime(new Date(event.startsAt))}</span>{" "}
							<span>{event.location}</span>{" "}
							<span>{formatPrice(event.priceCents)}</span>{" "}
							<span>Vagas disponíveis: {event.availableSeats}</span>
							{event.availableSeats === 0 ? (
								<p>Ingressos esgotados</p>
							) : (
								!user && (
									<Link to="/entrar" search={{ redirect: "/" }}>
										Entre para comprar
									</Link>
								)
							)}
						</li>
					))}
				</ul>
			)}
		</main>
	);
}
