# Scenovix Phase 16 — Backup & Disaster Recovery Plan

## 1. Recovery Architecture

- **Primary Database (Neon PostgreSQL)**:
  - **Automated Snapshots & PITR**: Configure Neon branch retention to match compliance needs (minimum 7-day PITR history recommended for production ticketing transactions).
  - **Off-Provider Logical Backups**: Schedule daily `pg_dump --format=custom` exports (`DATABASE_URL_DIRECT`) encrypted cleanly and replicated to independent S3/R2 storage with restricted IAM write-once/versioned permissions.
- **Media Storage (`MEDIA_UPLOAD_DIR` / Object Storage)**:
  - Enable bucket/volume snapshots and object versioning on uploaded movie posters and backdrops.
- **Secrets Escrow**:
  - Back up rotated `DATABASE_URL`, `JWT_*`, `TICKET_QR_*` (critical: losing `TICKET_QR_ENCRYPTION_SECRET` or `TICKET_QR_HMAC_SECRET` breaks QR inspection/validation of active unexpired customer tickets), and `SSLCOMMERZ_*` in a team password/secrets manager.

---

## 2. Controlled Restore & Integrity Drill Procedure

> **Rule:** Never test backups by restoring into production. Always restore to an isolated staging/recovery database first.

1. Create an isolated Neon restore branch (`neonctl branches create --parent main --timestamp <UTC>`) or fresh PostgreSQL target.
2. If restoring logical backup:
   `pg_restore --clean --if-exists --no-owner --dbname="$RECOVERY_DATABASE_URL_DIRECT" scenovix-daily.dump`
3. Verify schema & journal parity:
   `DATABASE_URL_DIRECT="$RECOVERY_DATABASE_URL_DIRECT" pnpm --filter @scenovix/database db:check`
4. Verify financial & inventory relational integrity:
   - Check counts on `bookings`, `payments`, `payment_transactions`, `refunds`, `tickets`, `ticket_checkins`, `showtime_seats`, `audit_logs`.
   - Boot staging API pointed at `$RECOVERY_DATABASE_URL` and confirm `GET /api/v1/health/ready` returns `200` and `/api/v1/admin/analytics/overview` reconciles cleanly.
5. Measure actual elapsed RPO/RTO during the staging drill before recording SLAs.

---

## 3. Current Verification Status

- **Verified Locally:** Schema migration reproducibility (`0000`–`0012`) cleanly builds an intact PostgreSQL database with all foreign keys, `onDelete: 'restrict'` protections, and check constraints inside PGlite WASM (`phase15-hardening-concurrency.e2e-spec.ts`, `drizzle-kit check`).
- **Pending Live Execution:** **Live Neon PITR and `pg_dump` / `pg_restore` drill has NOT been executed yet** because `pg_dump`/`pg_restore` binaries and rotated Neon credentials are not provisioned on this local host. Execute immediately once Staging Neon is provisioned and log measured RTO/RPO before production go-live.
