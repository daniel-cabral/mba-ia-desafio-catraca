import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { cancelEventFn } from "#/domain/cancellation.functions";
import type { OrganizerEvent } from "#/domain/events.server";

export function CancelSection({ event }: { event: OrganizerEvent }) {
	const router = useRouter();
	const cancelEvent = useServerFn(cancelEventFn);
	const [message, setMessage] = useState<string>();
	const [pending, setPending] = useState(false);

	if (event.status !== "published") return null;

	return (
		<section>
			<button
				type="button"
				disabled={pending}
				onClick={async () => {
					setPending(true);
					try {
						const result = await cancelEvent({ data: { eventId: event.id } });
						setMessage(
							result.ok
								? undefined
								: "Somente evento publicado pode ser cancelado",
						);
						await router.invalidate();
					} finally {
						setPending(false);
					}
				}}
			>
				Cancelar evento
			</button>
			{message && <p>{message}</p>}
		</section>
	);
}
