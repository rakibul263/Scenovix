CREATE TYPE "public"."payment_webhook_status" AS ENUM('RECEIVED', 'PROCESSED', 'DUPLICATE', 'IGNORED', 'FAILED');--> statement-breakpoint
ALTER TYPE "public"."booking_status" ADD VALUE 'PARTIALLY_REFUNDED' BEFORE 'REFUNDED';--> statement-breakpoint
ALTER TYPE "public"."payment_status" ADD VALUE 'EXPIRED' BEFORE 'PARTIALLY_REFUNDED';--> statement-breakpoint
ALTER TYPE "public"."payment_status" ADD VALUE 'REFUND_PENDING' BEFORE 'PARTIALLY_REFUNDED';--> statement-breakpoint
CREATE TABLE "payment_webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" varchar(64) NOT NULL,
	"event_key" varchar(255) NOT NULL,
	"provider_reference" varchar(255),
	"booking_id" uuid,
	"payment_id" uuid,
	"event_type" varchar(80) NOT NULL,
	"status" "payment_webhook_status" DEFAULT 'RECEIVED' NOT NULL,
	"signature_valid" boolean DEFAULT false NOT NULL,
	"payload" jsonb NOT NULL,
	"processing_note" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "booking_seats" ADD COLUMN "row_label_snapshot" varchar(16);--> statement-breakpoint
ALTER TABLE "booking_seats" ADD COLUMN "section_name_snapshot" varchar(100);--> statement-breakpoint
ALTER TABLE "booking_seats" ADD COLUMN "unit_price_snapshot" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "booking_status_history" ADD COLUMN "actor_type" varchar(32) DEFAULT 'SYSTEM' NOT NULL;--> statement-breakpoint
ALTER TABLE "booking_status_history" ADD COLUMN "correlation_id" varchar(128);--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "hold_group_id" uuid;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "payment_status_snapshot" "payment_status" DEFAULT 'PENDING' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "service_fee_amount" numeric(12, 2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "movie_id_snapshot" uuid;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "movie_title_snapshot" varchar(255);--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "poster_url_snapshot" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "branch_name_snapshot" varchar(150);--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "branch_timezone_snapshot" varchar(64);--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "cinema_name_snapshot" varchar(150);--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "screen_name_snapshot" varchar(120);--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "layout_version_id_snapshot" uuid;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "showtime_start_snapshot" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "showtime_end_snapshot" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "price_breakdown_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "cancellation_policy_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "requires_manual_review" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "reconciliation_note" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "gateway_session_key" varchar(255);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "gateway_url" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "bank_transaction_id" varchar(255);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "validation_id" varchar(255);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "failure_reason" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "verification_metadata" jsonb;--> statement-breakpoint
ALTER TABLE "refunds" ADD COLUMN "idempotency_key" varchar(128);--> statement-breakpoint
ALTER TABLE "refunds" ADD COLUMN "failure_reason" text;--> statement-breakpoint
ALTER TABLE "refunds" ADD COLUMN "metadata" jsonb;--> statement-breakpoint
ALTER TABLE "discounts" ADD COLUMN "movie_id" uuid;--> statement-breakpoint
ALTER TABLE "discounts" ADD COLUMN "showtime_id" uuid;--> statement-breakpoint
ALTER TABLE "ticket_pricing_rules" ADD COLUMN "time_window" varchar(32) DEFAULT 'ALL' NOT NULL;--> statement-breakpoint
ALTER TABLE "payment_webhook_events" ADD CONSTRAINT "payment_webhook_events_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_webhook_events" ADD CONSTRAINT "payment_webhook_events_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_webhook_events_provider_key_unique_idx" ON "payment_webhook_events" USING btree ("provider","event_key");--> statement-breakpoint
CREATE INDEX "payment_webhook_events_payment_idx" ON "payment_webhook_events" USING btree ("payment_id","received_at");--> statement-breakpoint
CREATE INDEX "payment_webhook_events_booking_idx" ON "payment_webhook_events" USING btree ("booking_id","received_at");--> statement-breakpoint
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_movie_id_movies_id_fk" FOREIGN KEY ("movie_id") REFERENCES "public"."movies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_showtime_id_showtimes_id_fk" FOREIGN KEY ("showtime_id") REFERENCES "public"."showtimes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_active_hold_group_unique_idx" ON "bookings" USING btree ("hold_group_id") WHERE "bookings"."hold_group_id" IS NOT NULL AND "bookings"."status" NOT IN ('FAILED', 'EXPIRED', 'CANCELLED');--> statement-breakpoint
CREATE INDEX "bookings_pending_expires_idx" ON "bookings" USING btree ("status","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "refunds_idempotency_key_unique_idx" ON "refunds" USING btree ("idempotency_key") WHERE "refunds"."idempotency_key" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_service_fee_nonnegative_chk" CHECK ("bookings"."service_fee_amount" >= 0);