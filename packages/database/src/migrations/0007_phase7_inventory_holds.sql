CREATE TYPE "public"."seat_hold_status" AS ENUM('ACTIVE', 'RELEASED', 'EXPIRED', 'CONSUMED');--> statement-breakpoint
ALTER TYPE "public"."seat_allocation_status" ADD VALUE 'SOLD' BEFORE 'BOOKED';--> statement-breakpoint
ALTER TYPE "public"."seat_allocation_status" ADD VALUE 'UNAVAILABLE';--> statement-breakpoint
CREATE TABLE "inventory_idempotency_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"operation" varchar(64) NOT NULL,
	"idempotency_key" varchar(128) NOT NULL,
	"request_hash" varchar(64) NOT NULL,
	"response_status" integer NOT NULL,
	"response_body" jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "seat_holds" ADD COLUMN "hold_group_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD COLUMN "branch_id" uuid;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD COLUMN "actor_user_id" uuid;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD COLUMN "channel" "booking_channel" DEFAULT 'ONLINE' NOT NULL;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD COLUMN "status" "seat_hold_status" DEFAULT 'ACTIVE' NOT NULL;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD COLUMN "token_hash" varchar(128);--> statement-breakpoint
ALTER TABLE "seat_holds" ADD COLUMN "extension_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD COLUMN "max_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD COLUMN "consumed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "section_id" uuid;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "row_id" uuid;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "seat_label_snapshot" varchar(32);--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "section_name_snapshot" varchar(100);--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "row_label_snapshot" varchar(16);--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "seat_number_snapshot" integer;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "x_position_snapshot" numeric(8, 4);--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "y_position_snapshot" numeric(8, 4);--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "is_accessible_snapshot" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "block_reason" text;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "blocked_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "blocked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "showtimes" ADD COLUMN "inventory_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "inventory_idempotency_keys" ADD CONSTRAINT "inventory_idempotency_keys_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_idem_actor_op_key_unique_idx" ON "inventory_idempotency_keys" USING btree ("actor_user_id","operation","idempotency_key");--> statement-breakpoint
CREATE INDEX "inventory_idem_expires_idx" ON "inventory_idempotency_keys" USING btree ("expires_at");--> statement-breakpoint
ALTER TABLE "seat_holds" ADD CONSTRAINT "seat_holds_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seat_holds" ADD CONSTRAINT "seat_holds_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD CONSTRAINT "showtime_seats_section_id_seating_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."seating_sections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD CONSTRAINT "showtime_seats_row_id_seat_rows_id_fk" FOREIGN KEY ("row_id") REFERENCES "public"."seat_rows"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD CONSTRAINT "showtime_seats_category_id_seat_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."seat_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD CONSTRAINT "showtime_seats_blocked_by_user_id_users_id_fk" FOREIGN KEY ("blocked_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "seat_holds_status_expires_idx" ON "seat_holds" USING btree ("status","expires_at");--> statement-breakpoint
CREATE INDEX "seat_holds_group_idx" ON "seat_holds" USING btree ("hold_group_id");--> statement-breakpoint
CREATE INDEX "seat_holds_actor_status_idx" ON "seat_holds" USING btree ("actor_user_id","status");--> statement-breakpoint
ALTER TABLE "seat_holds" ADD CONSTRAINT "seat_holds_extension_nonnegative_chk" CHECK ("seat_holds"."extension_count" >= 0);--> statement-breakpoint
ALTER TABLE "showtime_seats" ADD CONSTRAINT "showtime_seats_version_positive_chk" CHECK ("showtime_seats"."version" >= 1);