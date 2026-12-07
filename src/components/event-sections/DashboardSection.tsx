import { useMatch } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { getEventDashboardFn } from "#/domain/dashboard.functions";
import type { EventDashboard } from "#/domain/dashboard.server";
import type { OrganizerEvent } from "#/domain/events.server";
import { formatPrice } from "#/lib/format";

export function DashboardSection({ event }: { event: OrganizerEvent }) {
	const getDashboard = useServerFn(getEventDashboardFn);
	const updatedAt = useMatch({
		from: "/_organizer/organizador/eventos/$eventId",
		select: (match) => match.updatedAt,
	});
	const [dashboard, setDashboard] = useState<EventDashboard>();

	// biome-ignore lint/correctness/useExhaustiveDependencies: updatedAt is a refetch trigger, bumped when route mutations invalidate the page
	useEffect(() => {
		let current = true;
		getDashboard({ data: { eventId: event.id } }).then((result) => {
			if (current) setDashboard(result);
		});
		return () => {
			current = false;
		};
	}, [event.id, updatedAt, getDashboard]);

	return (
		<section>
			<h2>Painel</h2>
			<dl data-testid="dashboard">
				<dt>Confirmados</dt>
				<dd data-testid="dashboard-confirmed">{dashboard?.confirmed ?? "…"}</dd>
				<dt>Pendentes</dt>
				<dd data-testid="dashboard-pending">{dashboard?.pending ?? "…"}</dd>
				<dt>Check-ins</dt>
				<dd data-testid="dashboard-checkins">{dashboard?.checkIns ?? "…"}</dd>
				<dt>Vagas disponíveis</dt>
				<dd data-testid="dashboard-available">
					{dashboard?.availableSeats ?? "…"}
				</dd>
				<dt>Receita</dt>
				<dd data-testid="dashboard-revenue">
					{dashboard ? formatPrice(dashboard.revenueCents) : "…"}
				</dd>
				<dt>Estornados</dt>
				<dd data-testid="dashboard-refunded">{dashboard?.refunded ?? "…"}</dd>
			</dl>
		</section>
	);
}
