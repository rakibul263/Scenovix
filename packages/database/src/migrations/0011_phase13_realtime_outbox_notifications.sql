CREATE TYPE "public"."notification_category" AS ENUM('BOOKING', 'PAYMENT', 'TICKET', 'SHOWTIME', 'MOVIE', 'BRANCH_OPERATIONS', 'EMPLOYEE_ADMIN', 'SYSTEM_ALERT');--> statement-breakpoint
CREATE TYPE "public"."notification_delivery_status" AS ENUM('PENDING', 'DELIVERED', 'FAILED', 'SKIPPED');--> statement-breakpoint
CREATE TYPE "public"."realtime_outbox_status" AS ENUM('PENDING', 'PROCESSING', 'DELIVERED', 'FAILED', 'DEAD_LETTER');--> statement-breakpoint
CREATE TABLE "realtime_outbox_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_type" varchar(100) NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"aggregate_type" varchar(64) NOT NULL,
	"aggregate_id" varchar(128) NOT NULL,
	"sequence_number" integer,
	"branch_id" uuid,
	"showtime_id" uuid,
	"target_rooms" jsonb NOT NULL,
	"payload" jsonb NOT NULL,
	"correlation_id" varchar(128),
	"idempotency_key" varchar(160),
	"status" realtime_outbox_status DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"delivered_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "branch_id" uuid;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "category" "notification_category" DEFAULT 'SYSTEM_ALERT' NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "message" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "related_entity_type" varchar(64);--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "related_entity_id" varchar(128);--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "delivery_status" "notification_delivery_status" DEFAULT 'DELIVERED' NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "delivery_attempts" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "last_error" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "idempotency_key" varchar(160);--> statement-breakpoint
ALTER TABLE "realtime_outbox_events" ADD CONSTRAINT "realtime_outbox_events_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "realtime_outbox_events" ADD CONSTRAINT "realtime_outbox_events_showtime_id_showtimes_id_fk" FOREIGN KEY ("showtime_id") REFERENCES "public"."showtimes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "realtime_outbox_idempotency_unique_idx" ON "realtime_outbox_events" USING btree ("idempotency_key") WHERE "realtime_outbox_events"."idempotency_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "realtime_outbox_poll_idx" ON "realtime_outbox_events" USING btree ("status","next_attempt_at","created_at");--> statement-breakpoint
CREATE INDEX "realtime_outbox_aggregate_idx" ON "realtime_outbox_events" USING btree ("aggregate_type","aggregate_id");--> statement-breakpoint
CREATE INDEX "realtime_outbox_branch_created_idx" ON "realtime_outbox_events" USING btree ("branch_id","created_at");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_idempotency_unique_idx" ON "notifications" USING btree ("idempotency_key") WHERE "notifications"."idempotency_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "notifications_user_category_created_idx" ON "notifications" USING btree ("user_id","category","created_at");