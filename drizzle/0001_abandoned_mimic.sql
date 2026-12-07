CREATE TYPE "public"."gateway_outcome" AS ENUM('approved', 'declined');--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "gateway_outcome" "gateway_outcome";--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "gateway_due_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "tickets_gateway_due_idx" ON "tickets" USING btree ("gateway_due_at") WHERE "tickets"."status" = 'pending';