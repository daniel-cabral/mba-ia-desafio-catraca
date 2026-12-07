import type { EventStatus } from "../domain/events.server";
import type { TicketStatus } from "../domain/purchases.server";

const dateTimeFormat = new Intl.DateTimeFormat("pt-BR", {
	timeZone: "America/Sao_Paulo",
	day: "2-digit",
	month: "2-digit",
	year: "numeric",
	hour: "2-digit",
	minute: "2-digit",
	second: "2-digit",
	hourCycle: "h23",
});

const priceFormat = new Intl.NumberFormat("pt-BR", {
	style: "currency",
	currency: "BRL",
});

function parts(date: Date): Record<string, string> {
	const out: Record<string, string> = {};
	for (const p of dateTimeFormat.formatToParts(date)) out[p.type] = p.value;
	return out;
}

export function formatDateTime(date: Date): string {
	const p = parts(date);
	return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

export function formatPrice(cents: number): string {
	return priceFormat.format(cents / 100);
}

export function statusLabel(status: EventStatus): string {
	const labels: Record<EventStatus, string> = {
		draft: "Rascunho",
		published: "Publicado",
		cancelled: "Cancelado",
	};
	return labels[status];
}

export function ticketStatusLabel(status: TicketStatus): string {
	const labels: Record<TicketStatus, string> = {
		pending: "pendente",
		confirmed: "confirmado",
		declined: "recusado",
		cancelled: "cancelado",
		refunded: "estornado",
	};
	return labels[status];
}

export function toDateTimeLocal(date: Date): string {
	const p = parts(date);
	return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// Brazil has no daylight saving time since 2019, so the offset is fixed.
export function toIsoWithOffset(date: Date): string {
	const p = parts(date);
	return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}-03:00`;
}
