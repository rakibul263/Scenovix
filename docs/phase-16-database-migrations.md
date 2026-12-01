# Scenovix Phase 16 — Neon PostgreSQL Configuration & Migration Strategy

## 1. Neon Topology & Connection Pooling

- **Environment Isolation**: Maintain separate Neon branches or separate Neon projects for `development`, `staging`, and `production`.
- **Credential Rotation**: **Mandatory prior to staging/production setup** — rotate any Neon database password exposed during early development. Never reuse credentials across environments.
- **Connection Separation**:
  - Runtime (`apps/api`): Uses `DATABASE_URL` pointing to Neon's PgBouncer connection pooler (`...-pooler.<region>.aws.neon.tech/...?sslmode=require`) with `maxPoolConnections: 10` per API instance (`packages/database/src/config.ts`). Size pool totals cleanly: `(API replicas * 10) + migration_connections(1) < Neon plan max_connections`.
  - Migrations (`db:migrate:prod`): Uses `DATABASE_URL_DIRECT` (unpooled direct endpoint) when present, falling back to `DATABASE_URL`, with `max: 1` pool connection.
- **Seed Safety Guarantee**: `packages/database/src/seed/index.ts` and `development.ts` explicitly throw if `NODE_ENV === 'production'`. Production databases must **never** receive development seed data (`admin@scenovix.local` / demo passwords).

---

## 2. Locked Production Migration Strategy (`drizzle-orm/migrator`)

- **`drizzle-kit push` is strictly forbidden in staging and production.** All schema updates flow exclusively through reviewed SQL files under `packages/database/src/migrations/` (`0000`–`0012`) registered in `meta/_journal.json`.
- **Execution Locking (`packages/database/src/migrate.ts` -> `pnpm --filter @scenovix/database db:migrate:prod`)**:
  - Connects using a pinned `pg` client session (`max: 1`).
  - Acquires `SELECT pg_advisory_lock(839201451)` so concurrent CI jobs or container boots serialize cleanly without racing `__drizzle_migrations`.
  - Runs Drizzle's official transactional SQL migrator (`migrate(db, { migrationsFolder })`).
  - Releases `pg_advisory_unlock(839201451)` cleanly in `finally` and exits non-zero on failure without logging `DATABASE_URL`.

---

## 3. Pre-Migration Checklist & Expand-and-Contract Discipline

1. Verify a recent recoverable Neon snapshot / PITR restore point exists cleanly.
2. Inspect generated SQL (`drizzle-kit check` passed; manually review DDL locks).
3. Verify zero breaking table drops or non-nullable additions without defaults (**Expand-and-Contract**: add nullable column/index -> deploy code writing both -> backfill -> enforce `NOT NULL` constraint in a subsequent release).
4. Execute migration first against `staging` branch (`DATABASE_URL_DIRECT`), verify API startup + `/api/v1/health/ready`, then obtain approval for `production-migrations`.
5. On migration failure: halt application deploy immediately (`production-deploy.yml` stops before API deploy), inspect locks & `__drizzle_migrations`, restore PITR or author a forward-fix SQL migration cleanly rather than destructively dropping financial tables.
