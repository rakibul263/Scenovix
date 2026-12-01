CREATE TYPE "public"."layout_element_orientation" AS ENUM('HORIZONTAL', 'VERTICAL', 'NONE');--> statement-breakpoint
CREATE TYPE "public"."layout_element_type" AS ENUM('AISLE', 'WALKWAY', 'ACCESSIBLE_SPACE', 'EXIT', 'STAIRS', 'CUSTOM');--> statement-breakpoint
ALTER TYPE "public"."screen_type" ADD VALUE 'PREMIUM';--> statement-breakpoint
ALTER TYPE "public"."screen_type" ADD VALUE 'CUSTOM';--> statement-breakpoint
CREATE TABLE "layout_elements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"layout_version_id" uuid NOT NULL,
	"element_type" "layout_element_type" NOT NULL,
	"label" varchar(80) NOT NULL,
	"orientation" "layout_element_orientation" DEFAULT 'NONE' NOT NULL,
	"x_position" numeric(8, 4) NOT NULL,
	"y_position" numeric(8, 4) NOT NULL,
	"width" numeric(8, 4) NOT NULL,
	"height" numeric(8, 4) NOT NULL,
	"rotation" numeric(7, 3) DEFAULT '0.000' NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "layout_elements_x_nonnegative_chk" CHECK ("layout_elements"."x_position" >= 0),
	CONSTRAINT "layout_elements_y_nonnegative_chk" CHECK ("layout_elements"."y_position" >= 0),
	CONSTRAINT "layout_elements_width_positive_chk" CHECK ("layout_elements"."width" > 0),
	CONSTRAINT "layout_elements_height_positive_chk" CHECK ("layout_elements"."height" > 0)
);
--> statement-breakpoint
CREATE TABLE "layout_publication_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"screen_id" uuid NOT NULL,
	"layout_version_id" uuid NOT NULL,
	"previous_version_id" uuid,
	"published_by" uuid,
	"total_capacity" integer NOT NULL,
	"category_breakdown" jsonb NOT NULL,
	"notes" text,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "seat_categories" ALTER COLUMN "code" SET DATA TYPE varchar(64) USING "code"::text;--> statement-breakpoint
ALTER TABLE "cinemas" ADD COLUMN "location_within_branch" varchar(150);--> statement-breakpoint
ALTER TABLE "screens" ADD COLUMN "code" varchar(32);--> statement-breakpoint
ALTER TABLE "screens" ADD COLUMN "custom_type_label" varchar(64);--> statement-breakpoint
ALTER TABLE "screens" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "screens" ADD COLUMN "orientation" varchar(32) DEFAULT 'FRONT_CENTER' NOT NULL;--> statement-breakpoint
ALTER TABLE "screen_layout_versions" ADD COLUMN "is_current_published" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "screen_layout_versions" ADD COLUMN "source_version_id" uuid;--> statement-breakpoint
ALTER TABLE "screen_layout_versions" ADD COLUMN "lock_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "screen_layout_versions" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "screen_layout_versions" ADD COLUMN "published_by" uuid;--> statement-breakpoint
ALTER TABLE "seat_categories" ADD COLUMN "category_type" varchar(32) DEFAULT 'CUSTOM' NOT NULL;--> statement-breakpoint
ALTER TABLE "seat_categories" ADD COLUMN "is_sellable" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "seat_categories" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "seat_categories" ADD COLUMN "display_order" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "seat_rows" ADD COLUMN "row_spacing" numeric(8, 4) DEFAULT '1.0000' NOT NULL;--> statement-breakpoint
ALTER TABLE "seat_rows" ADD COLUMN "alignment" varchar(24) DEFAULT 'CENTER' NOT NULL;--> statement-breakpoint
ALTER TABLE "seating_sections" ADD COLUMN "custom_type_label" varchar(64);--> statement-breakpoint
ALTER TABLE "seating_sections" ADD COLUMN "horizontal_spacing" numeric(8, 4) DEFAULT '0.0000' NOT NULL;--> statement-breakpoint
ALTER TABLE "seating_sections" ADD COLUMN "vertical_spacing" numeric(8, 4) DEFAULT '0.0000' NOT NULL;--> statement-breakpoint
ALTER TABLE "seating_sections" ADD COLUMN "metadata" jsonb;--> statement-breakpoint
ALTER TABLE "seats" ADD COLUMN "stable_seat_key" varchar(64);--> statement-breakpoint
ALTER TABLE "seats" ADD COLUMN "is_sellable" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "seats" ADD COLUMN "accessibility_type" varchar(48);--> statement-breakpoint
ALTER TABLE "seats" ADD COLUMN "companion_seat_label" varchar(24);--> statement-breakpoint
ALTER TABLE "seats" ADD COLUMN "accessibility_notes" text;--> statement-breakpoint
ALTER TABLE "layout_elements" ADD CONSTRAINT "layout_elements_layout_version_id_screen_layout_versions_id_fk" FOREIGN KEY ("layout_version_id") REFERENCES "public"."screen_layout_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layout_publication_history" ADD CONSTRAINT "layout_publication_history_screen_id_screens_id_fk" FOREIGN KEY ("screen_id") REFERENCES "public"."screens"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layout_publication_history" ADD CONSTRAINT "layout_publication_history_layout_version_id_screen_layout_versions_id_fk" FOREIGN KEY ("layout_version_id") REFERENCES "public"."screen_layout_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layout_publication_history" ADD CONSTRAINT "layout_publication_history_previous_version_id_screen_layout_versions_id_fk" FOREIGN KEY ("previous_version_id") REFERENCES "public"."screen_layout_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layout_publication_history" ADD CONSTRAINT "layout_publication_history_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "layout_elements_layout_idx" ON "layout_elements" USING btree ("layout_version_id");--> statement-breakpoint
CREATE INDEX "layout_publication_history_screen_idx" ON "layout_publication_history" USING btree ("screen_id","published_at");--> statement-breakpoint
CREATE UNIQUE INDEX "layout_publication_history_version_unique_idx" ON "layout_publication_history" USING btree ("layout_version_id");--> statement-breakpoint
ALTER TABLE "screen_layout_versions" ADD CONSTRAINT "screen_layout_versions_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "screens_cinema_code_unique_idx" ON "screens" USING btree ("cinema_id","code") WHERE "screens"."code" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "screen_layout_versions_current_published_unique_idx" ON "screen_layout_versions" USING btree ("screen_id") WHERE "screen_layout_versions"."is_current_published" = true;--> statement-breakpoint
ALTER TABLE "screen_layout_versions" ADD CONSTRAINT "screen_layout_versions_lock_positive_chk" CHECK ("screen_layout_versions"."lock_version" >= 1);--> statement-breakpoint
ALTER TABLE "seat_rows" ADD CONSTRAINT "seat_rows_row_spacing_positive_chk" CHECK ("seat_rows"."row_spacing" > 0);