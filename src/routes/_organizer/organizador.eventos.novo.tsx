import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { EventForm, type EventFormProps } from "#/components/EventForm";
import { createEventFn } from "#/domain/events.functions";

export const Route = createFileRoute("/_organizer/organizador/eventos/novo")({
	component: NewEventPage,
});

function NewEventPage() {
	const createEvent = useServerFn(createEventFn);
	const [fields, setFields] = useState<EventFormProps["fields"]>();
	const [pending, setPending] = useState(false);

	return (
		<main>
			<h1>Novo evento</h1>
			<EventForm
				submitLabel="Criar evento"
				fields={fields}
				pending={pending}
				onSubmit={async (input) => {
					setPending(true);
					try {
						// A successful creation redirects, so only failures return here.
						const result = await createEvent({ data: input });
						if (result) setFields(result.fields);
					} finally {
						setPending(false);
					}
				}}
			/>
		</main>
	);
}
