import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import {
	listEventsOnSaleFn,
	purchaseTicketFn,
} from "#/domain/purchases.functions";
import type { PurchaseError } from "#/domain/purchases.server";
import { formatDateTime, formatPrice } from "#/lib/format";

export const Route = createFileRoute("/")({
	loader: () => listEventsOnSaleFn(),
	component: Home,
});

const PURCHASE_ERROR_TEXT: Record<PurchaseError, string> = {
	invalid_request: "Informe os 16 dígitos do cartão",
	sold_out: "Ingressos esgotados",
	event_not_available: "Evento indisponível",
};

function PurchaseForm({
	eventId,
	onRefused,
}: {
	eventId: string;
	onRefused: (error: PurchaseError) => void;
}) {
	const purchaseTicket = useServerFn(purchaseTicketFn);
	const router = useRouter();
	const [pending, setPending] = useState(false);

	return (
		<form
			onSubmit={async (event) => {
				event.preventDefault();
				const form = new FormData(event.currentTarget);
				setPending(true);
				try {
					// A successful purchase redirects, so only refusals return here.
					const result = await purchaseTicket({
						data: { eventId, cardNumber: String(form.get("cardNumber")) },
					});
					if (result) {
						onRefused(result.error);
						await router.invalidate();
					}
				} finally {
					setPending(false);
				}
			}}
		>
			<label>
				Número do cartão
				<input name="cardNumber" inputMode="numeric" autoComplete="off" />
			</label>
			<button type="submit" disabled={pending}>
				Comprar
			</button>
		</form>
	);
}

function Home() {
	const { user } = Route.useRouteContext();
	const events = Route.useLoaderData();
	// Page level, so the message survives the reload that drops the event.
	const [refusal, setRefusal] = useState<PurchaseError | null>(null);
	return (
		<main>
			<h1>Catraca</h1>
			{user && <p>Olá, {user.name}</p>}
			{refusal && <p role="alert">{PURCHASE_ERROR_TEXT[refusal]}</p>}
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
							) : !user ? (
								<Link to="/entrar" search={{ redirect: "/" }}>
									Entre para comprar
								</Link>
							) : (
								user.role === "participant" && (
									<PurchaseForm eventId={event.id} onRefused={setRefusal} />
								)
							)}
						</li>
					))}
				</ul>
			)}
		</main>
	);
}
