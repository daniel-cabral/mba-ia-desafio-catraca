export type TicketStatus =
	| "pending"
	| "confirmed"
	| "declined"
	| "cancelled"
	| "refunded";
export type GatewayOutcome = "approved" | "declined";
export type Buyer =
	| { channel: "storefront"; participantId: string; email: string }
	| { channel: "partner"; email: string };
export type PurchaseError =
	| "invalid_request"
	| "event_not_available"
	| "sold_out";
export type PurchasedTicket = {
	id: string;
	code: string;
	eventId: string;
	status: "pending";
};
export type EventOnSale = {
	id: string;
	name: string;
	startsAt: Date;
	location: string;
	priceCents: number;
	availableSeats: number;
};
export type MyTicket = {
	id: string;
	code: string;
	status: TicketStatus;
	eventName: string;
	createdAt: Date;
};
