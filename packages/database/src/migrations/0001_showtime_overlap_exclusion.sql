-- Custom migration: Prevent overlapping scheduled/active showtimes on the same screen,
-- accounting for the screen turnaround buffer (`turnaround_ends_at`).
CREATE EXTENSION IF NOT EXISTS "btree_gist";
--> statement-breakpoint
ALTER TABLE "showtimes"
  ADD CONSTRAINT "showtimes_no_screen_overlap_excl"
  EXCLUDE USING gist (
    "screen_id" WITH =,
    tstzrange("start_time", "turnaround_ends_at", '[)') WITH &&
  )
  WHERE ("status" IN ('SCHEDULED', 'ACTIVE'));
