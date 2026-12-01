ALTER TYPE "public"."movie_media_type" ADD VALUE 'BACKDROP' BEFORE 'BANNER';--> statement-breakpoint
ALTER TYPE "public"."movie_media_type" ADD VALUE 'GALLERY' BEFORE 'STILL';--> statement-breakpoint
ALTER TYPE "public"."movie_status" ADD VALUE 'COMING_SOON' BEFORE 'ARCHIVED';--> statement-breakpoint
ALTER TYPE "public"."movie_status" ADD VALUE 'NOW_SHOWING' BEFORE 'ARCHIVED';--> statement-breakpoint
ALTER TYPE "public"."movie_status" ADD VALUE 'ENDED' BEFORE 'ARCHIVED';--> statement-breakpoint
ALTER TYPE "public"."showtime_status" ADD VALUE 'DRAFT' BEFORE 'SCHEDULED';--> statement-breakpoint
ALTER TYPE "public"."showtime_status" ADD VALUE 'PUBLISHED' BEFORE 'ACTIVE';--> statement-breakpoint
ALTER TABLE "movies" ALTER COLUMN "age_rating" SET DATA TYPE varchar(32);--> statement-breakpoint
ALTER TABLE "genres" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "genres" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "genres" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "genres" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "movie_branches" ADD COLUMN "branch_status" varchar(32) DEFAULT 'PUBLISHED' NOT NULL;--> statement-breakpoint
ALTER TABLE "movie_cast" ADD COLUMN "credit_type" varchar(16) DEFAULT 'CAST' NOT NULL;--> statement-breakpoint
ALTER TABLE "movie_cast" ADD COLUMN "biography" text;--> statement-breakpoint
ALTER TABLE "movie_media" ADD COLUMN "storage_provider" varchar(32) DEFAULT 'EXTERNAL_URL' NOT NULL;--> statement-breakpoint
ALTER TABLE "movie_media" ADD COLUMN "storage_key" varchar(255);--> statement-breakpoint
ALTER TABLE "movie_media" ADD COLUMN "mime_type" varchar(120);--> statement-breakpoint
ALTER TABLE "movie_media" ADD COLUMN "file_size_bytes" integer;--> statement-breakpoint
ALTER TABLE "movies" ADD COLUMN "original_title" varchar(255);--> statement-breakpoint
ALTER TABLE "movies" ADD COLUMN "full_synopsis" text;--> statement-breakpoint
ALTER TABLE "movies" ADD COLUMN "end_date" date;--> statement-breakpoint
ALTER TABLE "movies" ADD COLUMN "subtitle_languages" text[] DEFAULT ARRAY[]::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "movies" ADD COLUMN "production_country" varchar(100);--> statement-breakpoint
ALTER TABLE "movies" ADD COLUMN "age_rating_system" varchar(64);--> statement-breakpoint
ALTER TABLE "movies" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "movies" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ticket_pricing_rules" ADD COLUMN "category_adjustment" numeric(12, 2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket_pricing_rules" ADD COLUMN "day_type" varchar(32) DEFAULT 'ALL' NOT NULL;--> statement-breakpoint
ALTER TABLE "showtimes" ADD COLUMN "turnaround_minutes" integer DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE "showtimes" ADD COLUMN "base_price" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "showtimes" ADD COLUMN "pricing_currency" varchar(3);--> statement-breakpoint
ALTER TABLE "showtimes" ADD COLUMN "pricing_preset_name" varchar(120);--> statement-breakpoint
ALTER TABLE "showtimes" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "showtimes" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "showtimes" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "showtimes" ADD COLUMN "cancellation_reason" text;--> statement-breakpoint
CREATE INDEX "genres_active_idx" ON "genres" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "movies_language_idx" ON "movies" USING btree ("language");--> statement-breakpoint
ALTER TABLE "movie_media" ADD CONSTRAINT "movie_media_file_size_nonnegative_chk" CHECK ("movie_media"."file_size_bytes" IS NULL OR "movie_media"."file_size_bytes" >= 0);--> statement-breakpoint
ALTER TABLE "movies" ADD CONSTRAINT "movies_end_after_release_chk" CHECK ("movies"."end_date" IS NULL OR "movies"."release_date" IS NULL OR "movies"."end_date" >= "movies"."release_date");--> statement-breakpoint
ALTER TABLE "showtimes" ADD CONSTRAINT "showtimes_turnaround_minutes_nonnegative_chk" CHECK ("showtimes"."turnaround_minutes" >= 0);--> statement-breakpoint
ALTER TABLE "showtimes" ADD CONSTRAINT "showtimes_base_price_nonnegative_chk" CHECK ("showtimes"."base_price" IS NULL OR "showtimes"."base_price" >= 0);