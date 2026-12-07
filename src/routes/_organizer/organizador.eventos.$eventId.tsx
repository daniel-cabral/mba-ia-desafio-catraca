import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { EventForm, type EventFormProps } from "#/components/EventForm";
import { CancelSection } from "#/components/event-sections/CancelSection";
import { CheckInSection } from "#/components/event-sections/CheckInSection";
import { DashboardSection } from "#/components/event-sections/DashboardSection";
import {
	getMyEventFn,
	publishEventFn,
	updateEventFn,
} from "#/domain/events.functions";
import {
	formatDateTime,
	formatPrice,
	statusLabel,
	toDateTimeLocal,
} from "#/lib/format";

export const Route = createFileRoute(
	"/_organizer/organizador/eventos/$eventId",
)({
	loader: ({ params }) => getMyEventFn({ data: { eventId: params.eventId } }),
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
	const event = Route.useLoaderData();
	const router = useRouter();
	const updateEvent = useServerFn(updateEventFn);
	const publishEvent = useServerFn(publishEventFn);
	const [fields, setFields] = useState<EventFormProps["fields"]>();
	const [message, setMessage] = useState<string>();
	const [pending, setPending] = useState(false);
	const startsAt = new Date(event.startsAt);

	const cancelledMessage = "Evento cancelado não pode ser alterado";

	return (
		<main data-testid="event-management">
			<h1>{event.name}</h1>
			<p>
				<span>{formatDateTime(startsAt)}</span> <span>{event.location}</span>{" "}
				<span>{event.capacity}</span>{" "}
				<span>{formatPrice(event.priceCents)}</span>{" "}
				<span>{statusLabel(event.status)}</span>
			</p>
			{event.status === "draft" && (
				<button
					type="button"
					disabled={pending}
					onClick={async () => {
						setPending(true);
						try {
							const result = await publishEvent({
								data: { eventId: event.id },
							});
							setFields(undefined);
							setMessage(result.ok ? undefined : cancelledMessage);
							await router.invalidate();
						} finally {
							setPending(false);
						}
					}}
				>
					Publicar
				</button>
			)}
			{event.status !== "cancelled" && (
				<EventForm
					initial={{
						name: event.name,
						startsAt: toDateTimeLocal(startsAt),
						location: event.location,
						capacity: String(event.capacity),
						price: (event.priceCents / 100).toFixed(2).replace(".", ","),
					}}
					submitLabel="Salvar alterações"
					fields={fields}
					message={message}
					pending={pending}
					onSubmit={async (input) => {
						setPending(true);
						try {
							const result = await updateEvent({
								data: { eventId: event.id, ...input },
							});
							if (result.ok) {
								setFields(undefined);
								setMessage("Alterações salvas");
							} else if (result.error === "invalid_input") {
								setFields(result.fields);
								setMessage(undefined);
							} else if (result.error === "capacity_below_occupied") {
								setFields(undefined);
								setMessage(
									`A lotação não pode ficar abaixo das vagas ocupadas (${result.occupied})`,
								);
							} else {
								setFields(undefined);
								setMessage(cancelledMessage);
							}
							await router.invalidate();
						} finally {
							setPending(false);
						}
					}}
				/>
			)}
			<CheckInSection event={event} />
			<CancelSection event={event} />
			<DashboardSection event={event} />
		</main>
	);
}
