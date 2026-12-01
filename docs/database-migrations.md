# Scenovix Database Migrations & Seeding Workflow

## Migration Configuration

- **Drizzle Config**: [`packages/database/drizzle.config.ts`](../packages/database/drizzle.config.ts)
- **Schema Entrypoint**: [`packages/database/src/schema/index.ts`](../packages/database/src/schema/index.ts)
- **Migrations Directory**: [`packages/database/src/migrations/`](../packages/database/src/migrations/)

### Connection Variables

Configure local environment variables in `.env` (never commit `.env`):

- `DATABASE_URL` — Neon PostgreSQL connection string (pooled `-pooler` endpoint supported for runtime).
- `DATABASE_URL_DIRECT` — Optional direct Neon connection string used by `drizzle-kit` for DDL migrations (falls back to `DATABASE_URL`).
- `SEED_DEV_PASSWORD` — Development-only password used to hash seeded local accounts (`scrypt`). Never set or run development seeds in production.

---

## Generated Migration Files

1. `0000_initial_scenovix_schema.sql` — Creates all 25 PostgreSQL enums, 47 tables, foreign keys, composite constraints, unique indexes, performance indexes, and CHECK constraints.
2. `0001_showtime_overlap_exclusion.sql` — Enables `btree_gist` and adds the `showtimes_no_screen_overlap_excl` exclusion constraint preventing overlapping `SCHEDULED`/`ACTIVE` showtimes per screen (including turnaround intervals).

---

## Commands

Run all commands from the repository root using `pnpm --filter @scenovix/database <script>`:

| Command                                        | Description                                                       |
| ---------------------------------------------- | ----------------------------------------------------------------- |
| `pnpm --filter @scenovix/database db:generate` | Generate a new SQL migration from Drizzle schema changes          |
| `pnpm --filter @scenovix/database db:check`    | Verify migration journal and snapshot consistency                 |
| `pnpm --filter @scenovix/database db:migrate`  | Apply pending SQL migrations to Neon PostgreSQL                   |
| `pnpm --filter @scenovix/database db:studio`   | Open Drizzle Studio to inspect tables locally                     |
| `pnpm --filter @scenovix/database db:seed:dev` | Run the idempotent development seed script                        |
| `pnpm --filter @scenovix/database db:seed`     | Run the workspace seed entrypoint (blocks `NODE_ENV=production`)  |
| `pnpm --filter @scenovix/database test`        | Run database schema, constraint, and idempotency validation tests |

---

## Development Seed Data Summary

Running `db:seed:dev` idempotently creates:

- **6 Roles** (`SUPER_ADMIN`, `BRANCH_MANAGER`, `BRANCH_SUPERVISOR`, `CASHIER`, `TICKET_OPERATOR`, `CUSTOMER`) and **18 Permissions** with `role_permissions` grants.
- **5 Seat Categories** (`STANDARD`, `PREMIUM`, `VIP`, `COUPLE`, `ACCESSIBLE`).
- **2 Branches**:
  - `Scenovix Branch 01` (`BR-01`, `America/New_York`, `USD`) with cinema, IMAX screen, and dynamic 3-section layout (`L`: 10×8, `C`: 12×14, `R`: 10×8 — 328 computed seats).
  - `Scenovix Branch 02` (`BR-02`, `Europe/London`, `GBP`) with cinema, Dolby Atmos screen, and distinct 4-section layout (`L`: 6×6, `C`: 8×10, `R`: 6×6, `B` balcony: 4×12 — 200 computed seats).
- **5 Development Staff Accounts**: 1 Super Admin, 2 Branch Managers, and 2 Cashiers with `scrypt` hashed passwords and POS terminals.
- **4 Genres**, **2 Published Movies** (with media, cast, genre, and branch records), **4 Ticket Pricing Rules**, and **2 Non-overlapping Showtimes** with initial `showtime_seats` inventory.
- Zero fake financial bookings, payments, or tickets are seeded.
