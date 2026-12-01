# Scenovix Phase 15 — Backup & Disaster Recovery Validation

## 1. Backup Strategy & Retention Architecture

- **Primary Database (Neon PostgreSQL):**
  - **Point-in-Time Recovery (PITR) & Snapshots:** Neon retains continuous WAL history (retention window depends on selected Neon plan: e.g., 24 hours Free / 7–30 days Launch/Scale/Business). Production requires a paid Neon tier providing >= 7 days PITR window + daily logical `pg_dump` encrypted snapshots stored in off-provider object storage.
  - **Environment Secret Recovery:** Platform secrets (`DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `TICKET_QR_HMAC_SECRET`, `TICKET_QR_ENCRYPTION_SECRET`, `SSLCOMMERZ_*`) must be backed up in an encrypted team secrets vault (1Password/Bitwarden/AWS Secrets Manager), never committed to Git.
  - **Media Storage Backup:** When `MEDIA_UPLOAD_DIR` is mounted to persistent volume or external object storage (S3/R2), enable object versioning + cross-region lifecycle backup.

---

## 2. Restore Procedure (Non-Production Verification Protocol)

1. Provision an isolated Neon restore branch (`neonctl branches create --parent main --timestamp <ISO_UTC>`) or fresh target PostgreSQL instance.
2. Restore logical dump if verifying `pg_dump`:
   - `pg_restore --clean --if-exists --no-owner --dbname="$TARGET_RESTORE_DATABASE_URL" backup.dump`
3. Verify schema & migration alignment:
   - `DATABASE_URL="$TARGET_RESTORE_DATABASE_URL" pnpm --filter @scenovix/database db:check`
4. Run read-only integrity sanity queries:
   - Confirm row counts on `branches`, `movies`, `showtimes`, `bookings`, `payments`, `tickets`, `audit_logs`.
   - Confirm zero orphaned financial references (`bookings` without `showtimes`, `payments` without `bookings`).
5. Never execute restore commands against the live production `DATABASE_URL`.

---

## 3. Local Restore Test Status (Honest Limitation Record)

- **Attempted / Checked Local Environment:** Neither `pg_dump`, `pg_restore`, `psql`, local PostgreSQL server, Docker, nor a provisioned Neon `.env` `DATABASE_URL` exist on this local machine.
- **What Was Verified Locally:** All 13 Drizzle SQL migrations (`0000`–`0012`) apply cleanly from empty state to an operational schema and pass schema consistency + seed/constraint tests inside `@electric-sql/pglite` WASM PostgreSQL (`drizzle-kit check` passed; `phase15-hardening-concurrency.e2e-spec.ts` executed full migrations cleanly).
- **Mandatory Staging Action:** **A physical backup & restore test (`pg_dump`/`pg_restore` or Neon PITR branch restore)** MUST be executed in staging against live Neon PostgreSQL and verified with `pnpm --filter @scenovix/database test` prior to declaring production go-live.
