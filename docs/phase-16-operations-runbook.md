# Scenovix Phase 16 — Operations, Rollback & Incident Runbook

## 1. Deployment Rollback Procedures

- **Frontend (`apps/web`)**: Use instant deployment rollback in Vercel (promote previous immutable production deployment) or redeploy previous Docker image digest. No DB rollback needed if API remains backward-compatible.
- **NestJS API (`apps/api`) & Worker**: Roll back to previous container image release/commit tag. `EventOutboxProcessor`, `HoldExpirationService`, and `BookingExpirationService` cleanly handle SIGTERM graceful shutdown (`app.enableShutdownHooks()`, Socket.IO `server.close()`, Neon `pool.end()`).
- **Database Schema Changes**:
  - **NEVER blindly drop or reverse a SQL migration after live production bookings/payments have been written.**
  - Recover cleanly via forward-fix SQL migration (using expand-and-contract patterns) or controlled Neon PITR branch switchover if severe corruption occurred.

---

## 2. Operational Incident Procedures

1. **Payment / Webhook Incident**
   - Pause promotion/marketing campaigns; check `/api/v1/admin/payments` and SSLCOMMERZ Merchant Portal settlement reports.
   - Verify no bookings have stale `requires_manual_review = true` without resolution; check `PAYMENT_WEBHOOK_INVALID_SIGNATURE` logs in `audit_logs`.
2. **Inventory Contention / Suspect Double-Booking Report**
   - Query `showtime_seats`, `seat_holds`, and `bookings` for the affected `showtime_id`. Because `showtime_seats` enforces unique `(showtime_id, seat_id)` with row-level `FOR UPDATE` locks and sorted lock ordering, examine `booking_status_history` to verify whether a late-payment conflict flagged `requiresManualReview`.
3. **Socket.IO Outage / Stale Seat Maps**
   - Verify `/api/v1/health/ready` and `REDIS_URL` connectivity (if multi-replica).
   - PostgreSQL remains authoritative: all checkout hold & booking APIs re-validate seat ownership atomically in transactions. Reconcile `DEAD_LETTER` events in `/admin/realtime` once connectivity recovers.
4. **Database Outage / Connection Saturation**
   - Confirm API uses Neon `-pooler` URL (`DATABASE_URL`) rather than direct endpoint (`DATABASE_URL_DIRECT`), check replica count * pool size (`10`) against Neon plan limit, and scale Neon compute or reduce idle replicas if needed.
5. **Credential Exposure / Rotation Procedure**
   - Immediately rotate exposed credential (including the pre-Phase-16 exposed Neon dev database password!).
   - Rotate `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` if token compromise is suspected (forces clean re-authentication).
   - **Never rotate `TICKET_QR_HMAC_SECRET` / `TICKET_QR_ENCRYPTION_SECRET` casually mid-event**, as active unexpired customer QR tickets depend on them for verification.
