-- Update overlapping showtimes exclusion constraint to protect SCHEDULED, PUBLISHED, and ACTIVE showtimes.
ALTER TABLE "showtimes" DROP CONSTRAINT IF EXISTS "showtimes_no_screen_overlap_excl";
--> statement-breakpoint
ALTER TABLE "showtimes"
  ADD CONSTRAINT "showtimes_no_screen_overlap_excl"
  EXCLUDE USING gist (
    "screen_id" WITH =,
    tstzrange("start_time", "turnaround_ends_at", '[)') WITH &&
  )
  WHERE ("status" IN ('SCHEDULED', 'PUBLISHED', 'ACTIVE'));
