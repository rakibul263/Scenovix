# Scenovix Phase 15 — Performance Measurement & Controlled Load Results

## 1. Benchmark Environment & Scope Constraints

- **Execution Mode:** Local macOS single-node test harness (`Node.js v24.11.0`, NestJS HTTP server listening on loopback `127.0.0.1`, Supertest HTTP requests).
- **Database Engine:** `@electric-sql/pglite` v0.6.1 (in-process WASM PostgreSQL executing real SQL migrations `0000`–`0012` with `btree_gist`).
- **Important Capacity Disclaimer:** Single-process WASM PostgreSQL runs serialized SQL inside the Node event loop and has zero network RTT compared to managed Neon PostgreSQL over TCP/WebSockets. These measurements validate application query design, N+1 avoidance, and zero-error concurrency stability—**not** maximum multi-node cloud production throughput capacity. Staging load tests against live Neon PostgreSQL remain required prior to high-traffic launch.

---

## 2. Controlled API Load Benchmark (`phase15-hardening-concurrency.e2e-spec.ts`)

| Endpoint                                         | Total Requests | Concurrent Workers | Throughput (req/s) | p50 (ms) | p95 (ms) | p99 (ms) | Error Rate |
| :----------------------------------------------- | :------------: | :----------------: | :----------------: | :------: | :------: | :------: | :--------: |
| `GET /api/v1/public/movies`                      |       40       |         8          |     **493.90**     |  10.37   |  41.67   |  44.14   |   0.00%    |
| `GET /api/v1/public/showtimes/:id/seats`         |       40       |         8          |     **51.05**      |  139.03  |  189.12  |  211.84  |   0.00%    |
| `GET /api/v1/admin/analytics/overview?preset=7d` |       25       |         5          |     **33.79**      |  142.08  |  169.23  |  177.77  |   0.00%    |
| `GET /api/v1/notifications`                      |       40       |         8          |     **72.40**      |  91.72   |  276.55  |  284.99  |   0.00%    |

---

## 3. Concurrency Contention & Locking Benchmarks (Same Run)

- **12-Worker Seat Hold Contention (`Promise.all` on 1 seat):** 1 HTTP `201`, 11 HTTP `409 Conflict`, 1 active DB hold row (0ms lock deadlocks or partial states).
- **10x Duplicate Payment Webhook Flood (`Promise.all` on signed event):** 1 processed (`verified: true`), 9 idempotent deduplications (`200 OK`), 1 `CAPTURE` transaction row, exact 1:1 ticket count issued.
- **10-Worker Parallel QR Ticket Check-In Race:** Strictly 1 `VALID` check-in and 9 `ALREADY_CHECKED_IN` rejections with 1 `ticket_checkins` row.

---

## 4. Production Indexing & Query Optimization Audit

- **Operational & Analytical Indexes Active (`0000`–`0012`):**
  - `showtime_seats_showtime_seat_unique_idx`, `seat_holds_active_seat_idx`, `payment_webhook_events_provider_key_unique_idx`, `ticket_checkins_ticket_unique_idx`
  - Phase 14 analytical composite indexes (`bookings_branch_created_idx`, `bookings_status_created_idx`, `cashier_shifts_branch_opened_idx`, `payments_status_created_idx`, `refunds_status_created_idx`)
  - Phase 13 outbox polling composite index (`realtime_outbox_poll_idx`).
- **Inventory Caching Policy:** Seat availability endpoints deliberately query authoritative persisted `showtime_seats` + `seat_holds` inside `Promise.all` rather than TTL-caching seat states, preventing stale over-selling.
- **Frontend Production Build Footprint (`pnpm build`):** 70 Next.js App Router pages compiled cleanly via Turbopack (`next build`, Node runtime without compile errors). Live browser Lighthouse / core-web-vitals profiling against a deployed CDN staging URL should be collected once staging hosting is provisioned.
