# Scenovix Phase 13 — Unified Real-Time Infrastructure, Outbox Reliability & Notifications

## 1. Architectural Principle

PostgreSQL remains the single source of truth across all portals (Customer Website, Branch POS, Entry Scanner, Super Admin). Socket.IO is a distribution layer for **committed domain events** and never acts as authoritative state storage or mutates bookings, inventory, payments, or tickets directly.

## 2. Gateway & Namespace Architecture

- **Unified Authenticated Gateway (`/realtime`)**: `RealtimeGateway` in `apps/api/src/modules/realtime/realtime.gateway.ts` provides a single Socket.IO connection per authenticated portal session.
  - Handshake tokens are accepted **only** via `handshake.auth.token` or the `Authorization: Bearer ...` header (`RealtimeAuthenticationService.extractHandshakeToken`). Query-string `?token=` attempts are explicitly rejected.
  - Default private rooms (`user:{userId}`, `notification:{userId}`) are joined automatically on connect; Super Admins join `admin:global`, and active branch staff join their assigned `branch:{branchId}` rooms (`RealtimeRoomManager`).
  - Room subscriptions (`room.subscribe`, `realtime.subscribe`, `showtime.subscribe`, `branch.subscribe`, `booking.subscribe`, `admin.subscribe`) validate ownership, branch assignments, and RBAC via `RealtimeAuthorizationService`.
  - Session revocation (`SessionsService.revokeSession`, `SessionsService.revokeAllUserSessions`) and employee deactivation/role revocation (`EmployeeManagementService`) immediately disconnect live sockets via `RealtimeConnectionRegistry` (`session.revoked`).
  - Clients cannot forge server domain events (`payment.confirmed`, `booking.confirmed`, `seat.sold`, `ticket.checked_in` return `UNTRUSTED_CLIENT_COMMAND`).

- **Backward-Compatible Bridges**:
  - `/realtime/seats` (`SeatRealtimeGateway`) preserves public read-only seat map updates and Phase 7 E2E contracts (`RealtimeSeatUpdatePayloadDto`), refactored onto `RealtimeAuthenticationService` and `RealtimeAuthorizationService`.
  - `/realtime/pos` (`PosRealtimeGateway`) preserves Phase 11 branch POS compatibility, refactored onto unified auth and authorization services.

## 3. Transactional Event Outbox (`realtime_outbox_events`)

- Producers (`SeatLockingService`, `HoldExpirationService`, `BookingsService`, `BookingExpirationService`, `PaymentService`, `PosSalesService`, `PosShiftsService`, `TicketVerificationService`) enqueue versioned `RealtimeEventEnvelope` payloads inside the active PostgreSQL transaction (`RealtimeEventPublisher.enqueueOutboxWithinTx`).
- If the database transaction rolls back, zero outbox events are committed.
- `EventOutboxProcessor` claims `PENDING` / due `FAILED` rows using PostgreSQL row locking (`FOR UPDATE SKIP LOCKED`), publishes via `RealtimeEventPublisher.publishImmediate`, marks rows `DELIVERED`, or retries with exponential backoff before transitioning exhausted records (`attempts >= maxAttempts`) to `DEAD_LETTER`.
- Super Admins can inspect live socket connections, approximate presence counters, Redis adapter status, and retry failed/dead-lettered outbox events via:
  - `GET /api/v1/admin/realtime/health`
  - `GET /api/v1/admin/realtime/outbox`
  - `POST /api/v1/admin/realtime/outbox/:eventId/retry`

## 4. Redis Pub/Sub Scaling & Single-Instance Fallback

`RealtimeRedisService` attaches `@socket.io/redis-adapter` using `ioredis` when `REDIS_URL` is configured and reachable. When `REDIS_URL` is absent or Redis is unavailable, Scenovix logs a warning cleanly and runs in single-instance Socket.IO room mode (`NOT_CONFIGURED` / `DEGRADED`) alongside PostgreSQL outbox coordination.

## 5. Persistent Notification Center

- Table `notifications` (extended in migration `0011_phase13_realtime_outbox_notifications.sql`) stores durable `IN_APP`, `EMAIL`, `SMS`, and `PUSH` notification records with category (`BOOKING`, `PAYMENT`, `TICKET`, `SHOWTIME`, `MOVIE`, `BRANCH_OPERATIONS`, `EMPLOYEE_ADMIN`, `SYSTEM_ALERT`), entity references, delivery status/attempts, and idempotency keys.
- External transports (`NotificationDeliveryService`) send email only when SMTP credentials exist and report honest `SKIPPED` status for unconfigured providers.
- Authenticated REST APIs (`GET /api/v1/notifications`, `GET /api/v1/notifications/unread-count`, `PATCH /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all`) enforce strict ownership (`notifications.userId = actor.id`).
- Frontend `RealtimeProvider`, `NotificationCenter`, `/account/notifications`, and `/admin/realtime` synchronize live updates and unread badges across portals via TanStack Query cache invalidation.
