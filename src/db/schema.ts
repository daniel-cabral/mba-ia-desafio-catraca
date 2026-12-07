// Source of every constraint below: specs/001-foundation/data-model.md
import { sql } from "drizzle-orm";
import {
	check,
	index,
	integer,
	pgEnum,
	pgTable,
	text,
	timestamp,
} from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", ["participant", "organizer"]);
export const eventStatus = pgEnum("event_status", [
	"draft",
	"published",
	"cancelled",
]);
export const salesChannel = pgEnum("sales_channel", ["storefront", "partner"]);
export const ticketStatus = pgEnum("ticket_status", [
	"pending",
	"confirmed",
	"declined",
	"cancelled",
	"refunded",
]);
export const gatewayOutcome = pgEnum("gateway_outcome", [
	"approved",
	"declined",
]);

const createdAt = () =>
	timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	email: text("email").notNull().unique(),
	passwordHash: text("password_hash").notNull(),
	role: userRole("role").notNull(),
	createdAt: createdAt(),
});

export const sessions = pgTable("sessions", {
	tokenHash: text("token_hash").primaryKey(),
	userId: text("user_id")
		.notNull()
		.references(() => users.id, { onDelete: "cascade" }),
	expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
	createdAt: createdAt(),
});

export const partnerKeys = pgTable("partner_keys", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	key: text("key").notNull().unique(),
	createdAt: createdAt(),
});

export const events = pgTable(
	"events",
	{
		id: text("id").primaryKey(),
		organizerId: text("organizer_id")
			.notNull()
			.references(() => users.id),
		name: text("name").notNull(),
		startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
		location: text("location").notNull(),
		capacity: integer("capacity").notNull(),
		priceCents: integer("price_cents").notNull(),
		status: eventStatus("status").notNull().default("draft"),
		createdAt: createdAt(),
	},
	(t) => [
		check("events_capacity_check", sql`${t.capacity} >= 1`),
		check("events_price_cents_check", sql`${t.priceCents} > 0`),
		index("events_organizer_id_idx").on(t.organizerId),
	],
);

export const tickets = pgTable(
	"tickets",
	{
		id: text("id").primaryKey(),
		eventId: text("event_id")
			.notNull()
			.references(() => events.id),
		code: text("code").notNull().unique(),
		channel: salesChannel("channel").notNull(),
		participantId: text("participant_id").references(() => users.id),
		buyerEmail: text("buyer_email").notNull(),
		priceCents: integer("price_cents").notNull(),
		status: ticketStatus("status").notNull().default("pending"),
		checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
		gatewayOutcome: gatewayOutcome("gateway_outcome"),
		gatewayDueAt: timestamp("gateway_due_at", { withTimezone: true }),
		createdAt: createdAt(),
	},
	(t) => [
		check("tickets_price_cents_check", sql`${t.priceCents} > 0`),
		check(
			"tickets_channel_participant_check",
			sql`(${t.channel} = 'storefront' and ${t.participantId} is not null) or (${t.channel} = 'partner' and ${t.participantId} is null)`,
		),
		index("tickets_event_id_status_idx").on(t.eventId, t.status),
		index("tickets_participant_id_idx").on(t.participantId),
		index("tickets_gateway_due_idx")
			.on(t.gatewayDueAt)
			.where(sql`${t.status} = 'pending'`),
	],
);
