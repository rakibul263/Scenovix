# Scenovix Phase 15 — Full-System Architecture & Readiness Audit

This audit is based on direct code inspection across `apps/api`, `apps/web`, `packages/database`, `packages/shared`, `packages/ui`, `.env.example`, `docker-compose.yml`, and existing test suites.

---

## 1. What Is Fully Implemented

- **Monorepo & Shared Contracts (`packages/shared`, `packages/ui`)**: Strict TypeScript configuration, money minor-unit arithmetic (`BigInt`), timezone conversion helpers (`branchLocalToUtcDate`, `utcToBranchLocalParts`), Zod schemas, RBAC enums/constants, formula-injection-safe CSV serializer (`buildCsvDocument`).
- **Relational Schema & Migrations (`packages/database`)**: 13 ordered SQL migrations (`0000`–`0012`) using normalized tables, `NUMERIC(12, 2)` financial fields, `timestamptz` columns, unique/check/exclusion (`btree_gist` showtime overlap) constraints, and `onDelete: 'restrict'` on financial and historical operational foreign keys (`bookings`, `payments`, `payment_transactions`, `refunds`, `tickets`, `showtimes`, `showtime_seats`, `screen_layout_versions`).
- **Authentication, Sessions & RBAC (`apps/api/src/modules/auth`, `sessions`, `roles`, `permissions`, `branch-access`)**: Argon2id hashing + automatic legacy hash rehash, per-account brute-force lockout, rotating opaque refresh tokens with reuse detection (`tokenVersion` invalidation + full session revocation), HttpOnly refresh cookie + double-submit CSRF cookie, global `AuthenticationGuard` + `RolesGuard` + `PermissionsGuard` + `BranchAccessGuard`, strict portal separation (customer vs employee).
- **Multi-Branch Cinema, Screen & Versioned Layout System (`apps/api/src/modules/admin`, `apps/web/app/admin/screens/...`)**: Dynamic layout builder supporting arbitrary seating categories, aisles, sections, rows, coordinates, immutable published layout versions (`screen_layout_versions`), and pinned layout references per showtime.
- **Movies, Public Catalogue & Showtime Scheduling (`admin/movies`, `admin/showtimes`, `public-catalogue`)**: Full catalogue APIs, branch availability, metadata/cast/crew, overlap prevention (`btree_gist`), and local-timezone showtime listing.
- **Centralized Seat Inventory & Atomic Locking (`modules/inventory`)**: Single shared `showtime_seats` inventory across Online, POS, and Admin; row-level locks (`SELECT ... FOR UPDATE` in sorted `seatId` order); multi-seat all-or-nothing holds; idempotency keys; hold extend/release/block/unblock; `HoldExpirationService`.
- **Interactive Customer Seat Map & Checkout Booking Engine (`modules/bookings`, `modules/payments`, `apps/web/components/seat-map`, `checkout`)**: Dynamic layout rendering, viewing-perspective geometry estimator (`seat-map-geometry`), pricing/discount calculation, server-authoritative hold countdown, `bookings` state machine, sandbox gateway simulator (`sandbox_test`), SSLCOMMERZ v4 initiation/signature verification/Order Validation API integration, webhook deduplication via `(provider, event_key)` unique index, late-payment seat conflict reconciliation, full & partial refund support, `BookingExpirationService`.
- **Multi-Branch POS, Cash Shifts & Receipts (`modules/pos`, `apps/web/app/pos`)**: Branch-scoped terminal management, cashier shift opening/closing/reconciliation with cash variance tracking, walk-in counter ticket sales consuming the same centralized inventory & booking engine, printable HTML receipts.
- **Digital QR Tickets & Entry Check-In (`modules/tickets`, `apps/web/app/pos/scanner`, `app/account/tickets`)**: 256-bit cryptographic tokens stored as HMAC-SHA256 hashes + AES-256-GCM encrypted credentials, single-use check-in protected by `FOR UPDATE` + unique `ticket_checkins` constraint, camera QR scanning (`jsqr`) with manual lookup/token fallback, entry policy windows, ticket voiding/revocation on refunds.
- **Unified Socket.IO Infrastructure, Transactional Outbox & Notification Center (`modules/realtime`, `modules/notifications`)**: `/realtime` gateway + legacy namespaces (`/realtime/seats`, `/realtime/pos`) sharing `WORKSPACE_WS_CORS`, handshake bearer/header auth (query-string tokens rejected), live connection revalidation & revocation eviction, `realtime_outbox_events` with `FOR UPDATE SKIP LOCKED`, exponential retry & dead-letter management UI, persistent per-user Notification Center.
- **Analytics, BI Dashboards & Multi-Format Exports (`modules/analytics`, `apps/web/app/admin/analytics`, `app/pos/analytics`)**: Multi-currency aggregation (`totalsByCurrency` + `byBranch`), historical `showtime_seats` capacity calculations, branch isolation, formula-safe CSV, XLSX (`exceljs`), PDF (`pdfkit`), audit-logged exports (`ANALYTICS_REPORT_EXPORTED`).

---

## 2. What Is Partially Implemented

- **Outbound Email / SMTP Delivery (`apps/api/src/modules/notifications/mail.service.ts`)**: `MailService.sendEmployeeInvitation()` checks whether `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASSWORD` are set, logs a message, and returns `{ delivered: true, transportConfigured: true }` **without actually sending SMTP mail**. Neither `nodemailer` nor any transactional email SDK is installed. Furthermore, `AuthService` (`registerCustomer`, `forgotPassword`, `resendVerification`) creates hashed verification/reset tokens in PostgreSQL without calling `MailService`.
- **Media Storage Persistence (`apps/api/src/modules/admin/movie-media/movie-media.service.ts`)**: Magic-byte validation (`JPEG`/`PNG`/`WebP`/`AVIF`), 5 MB size enforcement, UUID keys, and `nosniff` streaming are implemented cleanly, **but** files default to `os.tmpdir()/scenovix-media` when `MEDIA_UPLOAD_DIR` is unset (ephemeral local filesystem; no S3/R2/GCS object storage adapter).
- **Distributed Rate Limiting (`apps/api/src/common/guards/rate-limit.guard.ts`)**: Rate limiting works per API process (`Map` bounded at 5,000 buckets), but is not backed by Redis (`REDIS_URL`), so multi-instance horizontal deployments do not share rate-limit counters.
- **Health Check Endpoint (`apps/api/src/modules/health/health.controller.ts`)**: Returns static `{ status: 'healthy' }` HTTP `200` without verifying database connectivity (`SELECT 1`) or reporting worker readiness.

---

## 3. What Is Missing

- **Containerization & CI/CD Definitions**: No `Dockerfile` (`apps/api` / `apps/web`), no Kubernetes/Render/Vercel/Fly deployment manifests, and no `.github/workflows/` automated pipeline exist in the repository (`docker-compose.yml` defines only optional local Redis).
- **Real SMTP / SMS / Push Transport**: No SMTP client (`nodemailer`), SMS gateway, or transactional email template delivery exists.
- **Automated Browser Coverage Beyond Chrome**: No automated Safari/WebKit, Firefox, or Edge Playwright execution exists in the repo (`playwright.config.ts` targets `channel: 'chrome'`).
- **Pre-Commit Secrets / Git Baseline**: Repository currently has an initialized git workspace with no commits yet (`git log` has no commits).

---

## 4. What Needs Hardening / Pre-Phase-15 Findings

1. **QR Credential Fallback Risk in Production (`apps/api/src/modules/tickets/ticket-credential.service.ts` & `env.validation.ts`)**: When `TICKET_QR_HMAC_SECRET` / `TICKET_QR_ENCRYPTION_SECRET` are omitted, `TicketCredentialService` falls back to deriving keys from `JWT_ACCESS_SECRET` (or a hardcoded dev fallback string if unset). Rotating `JWT_ACCESS_SECRET` in production would invalidate all issued customer QR tickets, and omitting all secrets does not fail-fast inside `TicketCredentialService`.
2. **Express Reverse-Proxy / Body Limits / Request Correlation IDs (`apps/api/src/main.ts`)**:
   - No `trust proxy` configuration (`request.ip` collapses behind reverse proxies/CDNs, breaking per-IP rate limiting and audit IP accuracy).
   - Default Express body limit without explicit JSON/URL-encoded caps tuned for API safety.
   - No `X-Request-Id` / correlation-id middleware attaching traceable request IDs to structured logs and error responses.
3. **Production Env Guard Gaps (`apps/api/src/config/env.validation.ts`)**:
   - `DATABASE_URL` is `optional()` even when `NODE_ENV=production`.
   - When `PAYMENT_PROVIDER=sslcommerz` in `production`, `SSLCOMMERZ_STORE_ID` and `SSLCOMMERZ_STORE_PASSWORD` are not enforced by schema validation.
   - Dedicated `TICKET_QR_HMAC_SECRET` / `TICKET_QR_ENCRYPTION_SECRET` are not enforced in production.
4. **Database Validation Test Runner (`packages/database/test/database.validation.ts`)**: Fails `7/7` when `.env` `DATABASE_URL` is absent, causing root `pnpm test` to fail cleanly out-of-the-box without Neon credentials.
5. **External URL SSRF Edge Cases (`movie-media.service.ts`)**: Blocks IPv4 loopback/RFC1918 and `[::1]`, but omits IPv6 ULA (`fc00::/7`, `fd00::/8`), link-local (`fe80::`), and IPv4-mapped IPv6 (`::ffff:127.0.0.1`) host checks.
6. **Frontend Accessibility Gaps**:
   - `Dialog` / `DialogContent` (`apps/web/components/ui/dialog.tsx`) supports Escape close and `aria-modal="true"`, but does not auto-focus the dialog container, trap `Tab` navigation inside open modals, lock body scroll, or restore trigger focus on close.
   - POS QR Scanner result panel (`apps/web/app/pos/scanner/page.tsx`) lacks an `aria-live="polite"` announcement region for scan verdicts and lacks a skip-to-main-content landmark across shared shells.
7. **Live Health Check (`apps/api/src/modules/health/health.controller.ts`)**: Does not probe PostgreSQL connectivity on readiness checks.
8. **Hold & Booking Expiration Safeguards**:
   - `HoldExpirationService` should explicitly guard `s.bookingId === null` before returning held seats to `AVAILABLE`.
   - `BookingExpirationService` should re-verify `lte(bookings.expiresAt, txNow)` inside the `FOR UPDATE SKIP LOCKED` transaction before expiring a booking.
   - `EventOutboxProcessor` should recover stale `PROCESSING` rows whose worker crashed mid-flight after a lease timeout.
9. **Dependency Advisories (`pnpm audit`)**: `cross-spawn` (`<7.1.0`, Critical, dev), `esbuild` (`<=0.24.2`, Moderate, dev), `uuid` (`<11.1.1`, Moderate, via runtime `exceljs`).

---

## 5. What Has Only Frontend Implementation

- All core customer, POS, admin, and analytics routes tested in Phase 15 have matching NestJS API modules.
- **Exception / Client Simulation Caveat**: Playwright web E2E specs (`apps/web/e2e/*.spec.ts`) currently intercept API routes (`page.route(...)`) against mocked JSON responses rather than booting a live API + PostgreSQL stack during UI E2E runs.

---

## 6. What Has Backend Implementation Without UI Integration

- **Unconsumed Backend Capabilities**:
  - Live SMTP delivery (`MailService` has no real SMTP client; email verification and password reset tokens are generated/stored in Postgres without outbound email sending).
  - Redis horizontal Socket.IO adapter (`RealtimeRedisService`) exists and is wired dynamically when `REDIS_URL` is set, without a dedicated cluster status dashboard beyond single-instance telemetry on `/admin/realtime`.

---

## 7. What Has Not Been Tested Against Real Managed PostgreSQL (Neon)

- **`@neondatabase/serverless` WebSocket/HTTP Pool Runtime**: All API E2E tests (`test:e2e`) and schema tests run against in-process PGlite (`@electric-sql/pglite` WASM PostgreSQL with `btree_gist`) because neither Neon credentials (`DATABASE_URL`) nor local `postgres`/`docker` are present in this environment.
- **Connection Pooling / PgBouncer / Multi-Process Locking**: Cross-process TCP contention across multiple NestJS API worker processes connected to remote Neon PostgreSQL has **not** been executed here (only single-process concurrent `Promise.all` async worker contention in PGlite).

---

## 8. What Relies on External Credentials

- **Neon PostgreSQL**: `DATABASE_URL`, `DATABASE_URL_DIRECT`.
- **Payment Gateway (Bangladesh Live/Sandbox)**: `PAYMENT_PROVIDER=sslcommerz`, `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_SANDBOX`.
- **Outbound Email**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` (plus adding an actual SMTP transport implementation).
- **Multi-Instance Realtime / Rate Limiting (Optional / Scale-Out)**: `REDIS_URL`.
- **Cryptographic Secrets**: `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `TICKET_QR_HMAC_SECRET`, `TICKET_QR_ENCRYPTION_SECRET`.

---

## 9. Security Risks Summary

- **Critical / High Production Blockers if Misconfigured**:
  - Launching with `SMTP` stubs leaves customer email verification and self-service password reset non-functional without real mail transport.
  - Ephemeral `os.tmpdir()` media uploads lose movie posters/backdrops across container restarts if `MEDIA_UPLOAD_DIR` or object storage is not configured.
  - Relying on derived QR secrets without explicit `TICKET_QR_HMAC_SECRET` / `TICKET_QR_ENCRYPTION_SECRET` couples long-lived customer tickets to `JWT_ACCESS_SECRET` rotation.
  - Running multiple API instances without Redis breaks cross-instance HTTP rate limits and Socket.IO room broadcasts.

---

## 10. Production Deployment Blockers

1. Provision live Neon PostgreSQL (`DATABASE_URL`) and run `0000`–`0012` migrations + `db:check` + live `database.validation.ts`.
2. Implement and verify real transactional SMTP/email delivery in `MailService` (or external email API) for registration verification, password resets, and employee invitations.
3. Configure persistent media storage (`MEDIA_UPLOAD_DIR` backed by persistent volume or external object storage adapter).
4. Supply dedicated production secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `TICKET_QR_HMAC_SECRET`, `TICKET_QR_ENCRYPTION_SECRET`) and live/sandbox `SSLCOMMERZ_*` credentials with `PAYMENT_PROVIDER=sslcommerz`.
5. Run multi-browser verification (Safari macOS, iOS Safari, Firefox, Edge) and backup/restore tests (`pg_dump`/`pg_restore` or Neon PITR restore drill) in staging before go-live.
