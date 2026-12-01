# Scenovix Phase 16 — Production Monitoring, Logging & Alerting

## 1. Telemetry Architecture Built Into Scenovix

- **Correlation IDs & Structured JSON Logs (`apps/api`)**:
  - `main.ts` attaches validated/generated `X-Request-Id` response headers backed by `AsyncLocalStorage` (`requestContextStorage`).
  - `AppLoggerService` emits JSON-formatted single-line logs in `NODE_ENV=production` containing `timestamp`, `level`, `requestId`, `context`, and `message`.
- **Health & Readiness Endpoints**:
  - `GET /api/v1/health`: Fast liveness probe (`200`).
  - `GET /api/v1/health/ready`: Queries Neon PostgreSQL (`SELECT 1`); returns `200 ready` or `503 Service Unavailable`.

---

## 2. Production Signal Matrix & Alert Triggers

| Category                | Monitored Signal                                                                          | Source / Verification                                                       | Recommended Alert Condition                                                                     |
| :---------------------- | :---------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------- |
| **API Availability**    | `GET /api/v1/health/ready` non-200 or `5xx` spike                                         | Host health monitor + structured logs                                       | Consecutive 3 readiness failures (`~60s`) or `5xx` rate `> 1%`                                  |
| **API Latency**         | HTTP `p95` response latency                                                               | Host APM / ingress access logs                                              | Baseline from Phase 15 (`p95 < 250ms` local); alert if staging/prod `p95 > 1000ms` sustained 5m |
| **Database**            | Neon pool errors, active connections, slow queries                                        | Neon Metrics + `SELECT 1` probe                                             | Connection usage `> 80%` pool limit or readiness probe failure                                  |
| **Payments & Webhooks** | `PAYMENT_WEBHOOK_INVALID_SIGNATURE`, `LATE_PAYMENT_CONFLICT`, refund errors               | `audit_logs` + `payment_webhook_events` + structured logs                   | Any repeated invalid signature flood or `requires_manual_review = true` booking                 |
| **Inventory & Holds**   | Hold conflicts (`409`), failed sweeps                                                     | `HoldExpirationService`, `BookingExpirationService`, `audit_logs`           | Worker interval stall or sustained booking expiry backlog                                       |
| **Realtime & Workers**  | `realtime_outbox_events` (`FAILED` / `DEAD_LETTER`), Socket auth failures                 | `/admin/realtime` + `RealtimeAdminController` telemetry                     | Any event entering `DEAD_LETTER` (`attempts >= maxAttempts`)                                    |
| **Tickets & Security**  | Brute-force `LOGIN_LOCKED`, `RATE_LIMIT` `429`, cross-branch `403`, duplicate scan bursts | `audit_logs`, `ticket_scan_logs`, `RateLimitGuard` headers                  | Spike in account lockouts or repeated wrong-branch/forged scan attempts                         |
| **Secret Hygiene**      | No tokens, passwords, DB URLs, card numbers, or raw QR tokens in stdout/logs              | Audited via `redactGatewayPayload`, `DatabaseConfig`, `AllExceptionsFilter` | Reject any debug log statement referencing secrets in PR review                                 |
