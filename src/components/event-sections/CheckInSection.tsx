import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { checkInFn } from "#/domain/checkin.functions";
import type { CheckInResult } from "#/domain/checkin.server";
import type { OrganizerEvent } from "#/domain/events.server";

const MESSAGES: Record<CheckInResult, string> = {
	invalid_ticket: "Ingresso inválido para este evento",
	event_cancelled: "Evento cancelado",
	not_confirmed: "Ingresso não confirmado",
	already_used: "Ingresso já utilizado",
	admitted: "Entrada liberada",
};

export function CheckInSection({ event }: { event: OrganizerEvent }) {
	const router = useRouter();
	const checkIn = useServerFn(checkInFn);
	const [code, setCode] = useState("");
	const [result, setResult] = useState<CheckInResult>();
	const [pending, setPending] = useState(false);

	return (
		<section>
			<h2>Check-in</h2>
			<form
				onSubmit={async (e) => {
					e.preventDefault();
					setPending(true);
					try {
						const answer = await checkIn({
							data: { eventId: event.id, code },
						});
						setResult(answer.result);
						setCode("");
						await router.invalidate();
					} finally {
						setPending(false);
					}
				}}
			>
				<label>
					Código do ingresso
					<input value={code} onChange={(e) => setCode(e.target.value)} />
				</label>
				<button type="submit" disabled={pending}>
					Validar
				</button>
			</form>
			<p role="status" data-testid="checkin-result">
				{result && MESSAGES[result]}
			</p>
		</section>
	);
}
