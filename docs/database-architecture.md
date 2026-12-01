# Scenovix Database Architecture

## Overview

Scenovix uses **Neon PostgreSQL** paired with **Drizzle ORM** (`drizzle-orm/neon-serverless`) and **Drizzle Kit** inside [`@scenovix/database`](../packages/database/package.json). All 47 relational tables use UUID primary keys (`gen_random_uuid()`), timezone-aware timestamps (`timestamptz`), PostgreSQL enums, composite foreign keys for cross-entity consistency, and `numeric(12, 2)` financial columns.

---

## Connection & Pooling Strategy

- **Runtime Client** ([`client.ts`](../packages/database/src/client.ts)): Uses `@neondatabase/serverless` `Pool` with `drizzle-orm/neon-serverless` to support both connection pooling (compatible with Neon `-pooler` endpoints via `DATABASE_URL`) and multi-statement ACID transactions (`db.transaction(...)`, row-level `SELECT ... FOR UPDATE` in Phase 4+).
- **Migration Client** ([`drizzle.config.ts`](../packages/database/drizzle.config.ts)): Prefers `DATABASE_URL_DIRECT` when supplied for direct schema migrations, falling back to `DATABASE_URL`.
- **NestJS Integration** ([`database.service.ts`](../apps/api/src/database/database.service.ts)): Exposes `getClient()` and `checkHealth()` globally via `DatabaseModule`, and closes the Neon pool cleanly on `onModuleDestroy`.

---

## Multi-Branch Isolation Design

- Every operational branch lives in `branches` with a unique `code`, unique `slug`, per-branch `timezone`, and per-branch `currency`. No city, country, or timezone is hardcoded.
- Employees are linked to specific branches via `branch_employees` and branch-scoped roles via `user_roles.branch_id` (while global roles such as `SUPER_ADMIN` and `CUSTOMER` store `branch_id IS NULL`).
- Composite foreign keys enforce branch isolation across the entire hierarchy:
  - `screens (cinema_id, branch_id) -> cinemas (id, branch_id)`
  - `showtimes (screen_id, branch_id) -> screens (id, branch_id)`
  - `bookings (showtime_id, branch_id) -> showtimes (id, branch_id)`
  - `tickets (booking_id, branch_id) -> bookings (id, branch_id)`
  - `ticket_checkins (ticket_id, branch_id) -> tickets (id, branch_id)`
  - `cashier_shifts (terminal_id, branch_id) -> pos_terminals (id, branch_id)`
  - `cash_reconciliations (shift_id, branch_id) -> cashier_shifts (id, branch_id)`

---

## Dynamic Seating Layout & Versioning Architecture

Physical auditorium layouts are modeled dynamically through five normalized tables:

1. `seat_categories` — Configurable seat tiers (`STANDARD`, `PREMIUM`, `VIP`, `COUPLE`, `ACCESSIBLE`) with base price multipliers.
2. `screen_layout_versions` — Versioned layouts per screen (`version_number` unique per `screen_id`, `DRAFT` / `PUBLISHED` / `ARCHIVED`). `total_capacity` is a derived cache computed from active physical `seats`.
3. `seating_sections` — Arbitrary number of sections per layout (`LEFT`, `CENTER`, `RIGHT`, `BALCONY`, `CUSTOM`) with normalized coordinates and aisle configuration.
4. `seat_rows` — Arbitrary rows per section (`row_label`, `row_order`, `x_position`, `y_position`, `elevation_z`, `seat_spacing`, `row_curve`).
5. `seats` — Individual physical seats (`seat_number`, `seat_label`, `x_position`, `y_position`, `z_position`, `rotation`, `is_accessible`, `status`).

### Layout-to-Showtime Historical Integrity

- `showtimes` references **both** `screen_id` and `layout_version_id` via composite foreign key `(layout_version_id, screen_id) -> screen_layout_versions (id, screen_id)`.
- Editing a screen later creates a new `screen_layout_versions` row (`version_number + 1`). Existing `showtimes`, `showtime_seats`, `booking_seats`, and `tickets` remain anchored to their original `layout_version_id`.

### Viewing Perspective Coordinate System

Each `screen_layout_versions` record defines a normalized 3D auditorium space (`stage_width`, `stage_depth`, `layout_config`):

- `x_position`: Horizontal axis across the auditorium width (`0` = screen left).
- `y_position`: Depth axis from the screen plane (`0` = screen plane, increasing toward the back wall).
- `z_position` / `seat_rows.elevation_z`: Tier elevation height above floor level.
- `screens.screen_width`, `screens.screen_height`, and `screens.screen_position_config` (`centerX`, `centerY`, `centerZ`, `tiltDegrees`): Screen geometry used in Phase 4+ to calculate Euclidean viewing distance, horizontal azimuth angle, and vertical viewing angle without fabricating static angles.

---

## Showtime Overlap & Centralized Seat Inventory

- **Overlap Exclusion**: Migration `0001_showtime_overlap_exclusion.sql` enables `btree_gist` and adds `showtimes_no_screen_overlap_excl` (`EXCLUDE USING gist (screen_id WITH =, tstzrange(start_time, turnaround_ends_at, '[)') WITH &&) WHERE (status IN ('SCHEDULED', 'ACTIVE'))`), preventing overlapping scheduled/active showtimes on the same screen including turnaround buffers.
- **Per-Showtime Inventory (`showtime_seats`)**: Physical seats are never marked booked globally. Instead, each showtime instantiates `showtime_seats` rows uniquely keyed by `(showtime_id, seat_id)`, with composite FKs guaranteeing the seat belongs to the showtime's exact `layout_version_id`.
- **Concurrency & Seat Holds (`seat_holds`)**: Active holds are enforced with a partial unique index `WHERE released_at IS NULL` on `(showtime_id, seat_id)` (avoiding non-immutable `NOW()` predicates). In Phase 4+, seat acquisition will lock `showtime_seats` (`SELECT ... FOR UPDATE`), release expired holds (`expires_at <= NOW()`), and atomically update `status` and `seat_holds`.

---

## Unified Booking, Payment, and Ticket Traceability

- **Unified Channel Bookings**: Both `ONLINE` and `POS` sales write to `bookings` and `booking_seats`, storing customer, seat label, category, and ticket price snapshots so historical receipts stay immutable.
- **Financial Records**: `payments` (with unique `idempotency_key`), `payment_transactions`, and `refunds` use `numeric(12, 2)` with `> 0` CHECK constraints and `ON DELETE RESTRICT` to forbid cascading deletion of financial history.
- **Ticketing & Check-In**: `tickets` enforces a 1:1 relationship with `booking_seat_id` and stores only `qr_code_token_hash`. `ticket_checkins` enforces a unique constraint on `ticket_id` and composite FK `(ticket_id, branch_id)` to prevent cross-branch or duplicate check-ins.
