CREATE TYPE "public"."ticket_scan_result" AS ENUM('VALID', 'ALREADY_CHECKED_IN', 'CANCELLED', 'REFUNDED', 'EXPIRED', 'VOIDED', 'INVALID', 'WRONG_BRANCH', 'NOT_YET_VALID', 'SHOWTIME_CLOSED');--> statement-breakpoint
CREATE TYPE "public"."ticket_verification_method" AS ENUM('QR', 'MANUAL');--> statement-breakpoint
CREATE TABLE "ticket_scan_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" uuid,
	"booking_id" uuid,
	"branch_id" uuid NOT NULL,
	"showtime_id" uuid,
	"scanned_by_user_id" uuid NOT NULL,
	"terminal_id" uuid,
	"verification_method" "ticket_verification_method" NOT NULL,
	"result_code" "ticket_scan_result" NOT NULL,
	"failure_reason" text,
	"correlation_id" varchar(128),
	"scanned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ticket_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"from_status" "ticket_status",
	"to_status" "ticket_status" NOT NULL,
	"actor_type" varchar(32) DEFAULT 'SYSTEM' NOT NULL,
	"changed_by_user_id" uuid,
	"reason" text,
	"correlation_id" varchar(128),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ticket_status_history" ALTER COLUMN "from_status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "ticket_status_history" ALTER COLUMN "to_status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "tickets" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "tickets" ALTER COLUMN "status" SET DEFAULT 'ISSUED'::text;--> statement-breakpoint
UPDATE "tickets" SET "status" = 'ISSUED' WHERE "status" = 'VALID';--> statement-breakpoint
UPDATE "tickets" SET "status" = 'CHECKED_IN' WHERE "status" = 'USED';--> statement-breakpoint
DROP TYPE "public"."ticket_status";--> statement-breakpoint
CREATE TYPE "public"."ticket_status" AS ENUM('ISSUED', 'CHECKED_IN', 'CANCELLED', 'REFUNDED', 'EXPIRED', 'VOIDED');--> statement-breakpoint
ALTER TABLE "ticket_status_history" ALTER COLUMN "from_status" SET DATA TYPE "public"."ticket_status" USING "from_status"::"public"."ticket_status";--> statement-breakpoint
ALTER TABLE "ticket_status_history" ALTER COLUMN "to_status" SET DATA TYPE "public"."ticket_status" USING "to_status"::"public"."ticket_status";--> statement-breakpoint
ALTER TABLE "tickets" ALTER COLUMN "status" SET DEFAULT 'ISSUED'::"public"."ticket_status";--> statement-breakpoint
ALTER TABLE "tickets" ALTER COLUMN "status" SET DATA TYPE "public"."ticket_status" USING "status"::"public"."ticket_status";--> statement-breakpoint
ALTER TABLE "branch_settings" ADD COLUMN "entry_open_minutes_before" integer DEFAULT 45 NOT NULL;--> statement-breakpoint
ALTER TABLE "branch_settings" ADD COLUMN "entry_close_minutes_after_start" integer;--> statement-breakpoint
ALTER TABLE "branch_settings" ADD COLUMN "entry_instructions" text;--> statement-breakpoint
ALTER TABLE "ticket_checkins" ADD COLUMN "terminal_id" uuid;--> statement-breakpoint
ALTER TABLE "ticket_checkins" ADD COLUMN "verification_method" "ticket_verification_method" DEFAULT 'QR' NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket_checkins" ADD COLUMN "correlation_id" varchar(128);--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "customer_id" uuid;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "qr_code_credential_ciphertext" text;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "booking_reference_snapshot" varchar(32) NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "guest_name_snapshot" varchar(200);--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "movie_title_snapshot" varchar(255) NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "poster_url_snapshot" text;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "branch_name_snapshot" varchar(150) NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "branch_timezone_snapshot" varchar(64) NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "cinema_name_snapshot" varchar(150) NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "screen_name_snapshot" varchar(120) NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "showtime_start_snapshot" timestamp with time zone NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "showtime_end_snapshot" timestamp with time zone NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "seat_label_snapshot" varchar(24) NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "seat_category_snapshot" varchar(80) NOT NULL;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "entry_instructions_snapshot" text;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "checked_in_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "checked_in_terminal_id" uuid;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "refunded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "expired_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "voided_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "revocation_reason" text;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "credential_revoked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ticket_scan_logs" ADD CONSTRAINT "ticket_scan_logs_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_scan_logs" ADD CONSTRAINT "ticket_scan_logs_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_scan_logs" ADD CONSTRAINT "ticket_scan_logs_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_scan_logs" ADD CONSTRAINT "ticket_scan_logs_showtime_id_showtimes_id_fk" FOREIGN KEY ("showtime_id") REFERENCES "public"."showtimes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_scan_logs" ADD CONSTRAINT "ticket_scan_logs_scanned_by_user_id_users_id_fk" FOREIGN KEY ("scanned_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_scan_logs" ADD CONSTRAINT "ticket_scan_logs_terminal_id_pos_terminals_id_fk" FOREIGN KEY ("terminal_id") REFERENCES "public"."pos_terminals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_status_history" ADD CONSTRAINT "ticket_status_history_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_status_history" ADD CONSTRAINT "ticket_status_history_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_status_history" ADD CONSTRAINT "ticket_status_history_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ticket_scan_logs_branch_scanned_idx" ON "ticket_scan_logs" USING btree ("branch_id","scanned_at");--> statement-breakpoint
CREATE INDEX "ticket_scan_logs_ticket_scanned_idx" ON "ticket_scan_logs" USING btree ("ticket_id","scanned_at");--> statement-breakpoint
CREATE INDEX "ticket_status_history_ticket_created_idx" ON "ticket_status_history" USING btree ("ticket_id","created_at");--> statement-breakpoint
ALTER TABLE "ticket_checkins" ADD CONSTRAINT "ticket_checkins_terminal_id_pos_terminals_id_fk" FOREIGN KEY ("terminal_id") REFERENCES "public"."pos_terminals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_customer_id_users_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_checked_in_by_user_id_users_id_fk" FOREIGN KEY ("checked_in_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_checked_in_terminal_id_pos_terminals_id_fk" FOREIGN KEY ("checked_in_terminal_id") REFERENCES "public"."pos_terminals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tickets_customer_issued_idx" ON "tickets" USING btree ("customer_id","issued_at");--> statement-breakpoint
ALTER TABLE "branch_settings" ADD CONSTRAINT "branch_settings_entry_open_chk" CHECK ("branch_settings"."entry_open_minutes_before" >= 0);--> statement-breakpoint
ALTER TABLE "branch_settings" ADD CONSTRAINT "branch_settings_entry_close_chk" CHECK ("branch_settings"."entry_close_minutes_after_start" IS NULL OR "branch_settings"."entry_close_minutes_after_start" >= 0);