# Scenovix Phase 15 — Monitoring, Logging & Incident Response

## 1. Implemented Observability Controls

- **Structured Request-Scoped JSON Logging (`AppLoggerService` + `requestContextStorage`)**:
  - Every incoming HTTP request is assigned a validated/UUID `X-Request-Id` correlation header propagated via `AsyncLocalStorage` into structured JSON logs when `NODE_ENV=production` and surfaced in server error logs (`AllExceptionsFilter`).
  - Stack traces are kept exclusively in server logs (`statusCode >= 500`) and never returned in client API error responses.
- **Health & Readiness Probes (`HealthController`)**:
  - `GET /api/v1/health`: Lightweight liveness endpoint returning `200 OK` without exposing secrets.
  - `GET /api/v1/health/ready`: Executes `DatabaseService.checkHealth()` (`SELECT 1`), returning `200 { status: "ready", checks: { database: "up" } }` or `503 Service Unavailable` when database connectivity fails.
- **Sensitive Data Redaction**:
  - `DatabaseConfig` never prints raw `DATABASE_URL` strings on pool/startup failures.
  - `SslcommerzPaymentProvider.redactGatewayPayload()` masks `store_passwd`, `store_password`, `card_no`, `cvv`, and `verify_sign`.
  - Notification records never store raw QR verification tokens (`digital-tickets.e2e-spec.ts` asserts absence).
- **Transactional Outbox & Worker Telemetry**:
  - `/admin/realtime` + `RealtimeAdminController` expose live WebSocket connection counts, failed connections, and `realtime_outbox_events` backlog/dead-letter inspection and manual retry.

---

## 2. Incident Response Runbooks

1. **Payment Gateway Outage (SSLCOMMERZ)**
   - **Detection:** Spike in `502 PaymentVerificationFailed`, `PAYMENT_INITIATE_FAILED`, or stale `PROCESSING` payments.
   - **Action:** Inspect `/api/v1/admin/payments` and provider status page. Switch non-critical promotions offline if outage persists; `BookingExpirationService` automatically preserves active `PROCESSING` bookings while verifying before expiry so paid customers are not prematurely expired.
2. **Database Outage / Connection Exhaustion (Neon PostgreSQL)**
   - **Detection:** `/api/v1/health/ready` returns `503`; pool errors appear in stderr/logs.
   - **Action:** Check Neon dashboard compute/connection quota, verify pooled (`-pooler`) URL usage for runtime, verify no runaway deployment migrations are holding locks, and restore/scale Neon compute tier.
3. **Socket.IO / Real-Time Gateway Degradation**
   - **Detection:** Client reconnection alerts, increasing `realtime_outbox_events` (`PENDING`/`FAILED`/`DEAD_LETTER`).
   - **Action:** PostgreSQL holds/bookings remain unaffected because PostgreSQL is the authoritative source of truth. Verify `REDIS_URL` health if multi-instance adapter is enabled; retry `DEAD_LETTER` events via `/admin/realtime` after recovery. Clients automatically refetch authoritative HTTP seat maps on reconnect.
4. **Redis Outage (When Horizontal Adapter Enabled)**
   - **Detection:** Redis adapter publish/subscribe errors in logs.
   - **Action:** Fall back temporarily to single API instance (no cross-instance room broadcast gap) until Redis service recovers; transactional outbox preserves persisted state changes.
5. **Email / SMTP Delivery Outage**
   - **Detection:** `MailService` transport failures / unconfirmed verification tickets.
   - **Action:** Note Phase 15 audit confirmed no live SMTP client is wired yet (`MailService` stub). Until SMTP transport is added, password resets and verifications require an implemented email transport + provider credentials.
6. **Failed Database Migration**
   - **Detection:** CI/deploy migration job exits non-zero.
   - **Action:** Halt application rollout immediately. Inspect Neon migration lock and journal table (`__drizzle_migrations`), restore snapshot/PITR branch or write a forward-fix SQL migration cleanly.
7. **Corrupted Report Summary / Discrepancy**
   - **Detection:** Branch finance reports diverge from gateway settlement CSVs.
   - **Action:** Reconcile authoritative `payments` + `payment_transactions` + `refunds` rows (`AnalyticsService` computes directly from persisted transaction tables without pre-aggregated mutable summary caches).
8. **Suspected Double-Booking / Late Payment Conflict**
   - **Detection:** Booking flagged `requiresManualReview = true` (`LATE_PAYMENT_CONFLICT` notification).
   - **Action:** Check `bookings`, `booking_status_history`, and `showtime_seats`. Because DB locks + unique constraints prevent dual confirmed seats, issue full gateway refund or reassign alternate seats manually.
