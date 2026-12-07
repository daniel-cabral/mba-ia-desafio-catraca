import { createFileRoute, redirect } from "@tanstack/react-router";
import { listMyTicketsFn } from "#/domain/purchases.functions";
import { ticketStatusLabel } from "#/lib/format";

export const Route = createFileRoute("/meus-ingressos")({
	beforeLoad: ({ context, location }) => {
		if (!context.user) {
			throw redirect({ to: "/entrar", search: { redirect: location.href } });
		}
		if (context.user.role !== "participant") {
			throw redirect({ to: "/" });
		}
	},
	loader: () => listMyTicketsFn(),
	component: MyTickets,
});

function MyTickets() {
	const tickets = Route.useLoaderData();
	return (
		<main>
			<h1>Meus ingressos</h1>
			{tickets.length === 0 ? (
				<p>Você ainda não tem ingressos.</p>
			) : (
				<ul>
					{tickets.map((ticket) => (
						<li key={ticket.id} data-testid="my-ticket">
							<span>{ticket.eventName}</span>{" "}
							<span>{ticketStatusLabel(ticket.status)}</span>{" "}
							<span>{ticket.code}</span>
						</li>
					))}
				</ul>
			)}
		</main>
	);
}
