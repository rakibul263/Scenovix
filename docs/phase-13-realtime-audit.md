# Scenovix Phase 13 — Real-Time Infrastructure Audit

## 1. Existing Real-Time Implementation Inventory

### 1.1 Existing Socket.IO Server Configuration & NestJS Gateways

1. **`SeatRealtimeGateway`** ([`seat-realtime.gateway.ts`](file:///Users/shuvo/Programming/Projects/Scenovix/apps/api/src/modules/inventory/seat-realtime.gateway.ts))
   - **Namespace**: `/realtime/seats`
   - **Backing Publisher**: [`SeatRealtimeService`](file:///Users/shuvo/Programming/Projects/Scenovix/apps/api/src/modules/inventory/seat-realtime.service.ts) (`in-memory` NestJS `Server` reference + local `Set` listeners)
   - **Rooms**: `showtime:{showtimeId}`
   - **Inbound Events**: `showtime.subscribe`, `showtime.unsubscribe`
   - **Outbound Events**: `auth.error`, `seat.inventory.snapshot`, `seat.held`, `seat.released`, `seat.sold`, `seat.blocked`, `seat.hold.expired`, `seat.availability.updated`
2. **`PosRealtimeGateway`** ([`pos-realtime.gateway.ts`](file:///Users/shuvo/Programming/Projects/Scenovix/apps/api/src/modules/pos/pos-realtime.gateway.ts))
   - **Namespace**: `/realtime/pos`
   - **Backing Publisher**: [`PosRealtimeService`](file:///Users/shuvo/Programming/Projects/Scenovix/apps/api/src/modules/pos/pos-realtime.service.ts) (`in-memory` `Server` reference)
   - **Rooms**: `branch:{branchId}`
   - **Inbound Events**: `pos.branch.subscribe`, `pos.branch.unsubscribe`
   - **Outbound Events**: `auth.error`, `pos.shift.updated`, `pos.sale.created`, `pos.sale.cancelled`, `pos.sale.refunded`, `pos.receipt.printed`, `pos.reconciliation.updated`

### 1.2 Existing Authentication & Authorization Model

- Both gateways repeat identical connection authentication logic (`extractToken` via `handshake.auth.token` or `Authorization: Bearer ...`, `JwtTokenService.verifyAccessToken`, `SessionsService.getActiveSession`, `UsersService.findAuthContextById`, checking `status === 'ACTIVE'` and `tokenVersion`).
- Neither gateway handles session revocation, employee deactivation, or password/tokenVersion invalidation _after_ a socket connects.
- Both gateways declare `cors: { origin: true, credentials: true }` cleanly reflecting arbitrary origins instead of enforcing configured `CORS_ORIGIN`.

### 1.3 Existing Frontend Subscriptions & Reconnection

- **Customer & POS Seat Map** ([`use-seat-map-realtime.ts`](file:///Users/shuvo/Programming/Projects/Scenovix/apps/web/hooks/use-seat-map-realtime.ts)): Creates a dedicated `io('/realtime/seats')` connection per component instance, validates UUIDs, deduplicates stale `eventVersion <= lastAppliedVersion`, triggers `onReconcile()` on version gaps and reconnects, and invalidates/patches TanStack Query cache via `applyRealtimePatchToSeatMap`.
- **POS Branch Operations** ([`use-pos-realtime.ts`](file:///Users/shuvo/Programming/Projects/Scenovix/apps/web/hooks/use-pos-realtime.ts)): Opens a second independent Socket.IO connection to `/realtime/pos` inside `PosShell` and invalidates `['pos']` on POS events.
- **Admin & Customer Account / Notification Centers**: No real-time socket subscription or notification bell/center exists yet in Customer, POS, or Super Admin shells.

### 1.4 Existing Notification Infrastructure & Background Workers

- **`notifications` Table** ([`notifications.ts`](file:///Users/shuvo/Programming/Projects/Scenovix/packages/database/src/schema/notifications.ts)): Stores `user_id`, `channel` (`IN_APP`, `EMAIL`, `SMS`), `type`, `title`, `payload`, `is_read`, `read_at`, `sent_at`, `created_at`. Missing `category`, `message`, `related_entity_type`, `related_entity_id`, `branch_id`, `delivery_status`, `delivery_attempts`, `last_error`, `idempotency_key`.
- **`NotificationsModule`** ([`notifications.module.ts`](file:///Users/shuvo/Programming/Projects/Scenovix/apps/api/src/modules/notifications/notifications.module.ts)): Only provides [`MailService`](file:///Users/shuvo/Programming/Projects/Scenovix/apps/api/src/modules/notifications/mail.service.ts) (config-aware logger stub unless SMTP configured; no REST notification endpoints, no notification center UI, no real-time push).
- **`BookingNotificationService`** & **`TicketNotificationService`**: Best-effort direct database inserts outside transaction (`IN_APP` only) without retry queue or Socket.IO broadcast.
- **Background Workers**: `HoldExpirationService` (15s poll) and `BookingExpirationService` (15s poll) execute DB expiration transactions and call in-memory `SeatRealtimeService.emitAfterCommit`.

### 1.5 Existing Health & Redis Configuration

- `GET /api/v1/health` returns static JSON (`success`, `service`, `status`, `timestamp`) with no internal dependency telemetry exposed publicly.
- `docker-compose.yml` defines an optional `redis:7-alpine` container (`cache` profile) and `.env.example` / `env.validation.ts` already declare optional `REDIS_URL`, though no NestJS code currently connects to Redis.

---

## 2. Identified Gaps, Risks & Limitations

1. **Duplicate Gateways & Multiple Client Sockets**: Separate `/realtime/seats` and `/realtime/pos` gateways duplicate JWT/session auth logic and force browsers in POS (`PosShell` + `PosSeatMapSale`) to maintain two concurrent Socket.IO connections.
2. **Missing Unified Event Envelope & Correlation**: Current POS events lack standardized `eventId`, `schemaVersion`, `aggregateType`, `aggregateId`, `sequence`, and `correlationId`; seat events lack unified envelope wrapping (`eventId`, `schemaVersion`).
3. **Volatile In-Memory Delivery Only**: `SeatRealtimeService` and `PosRealtimeService` hold in-memory `Server` pointers; if an API process crashes or restarts between PostgreSQL commit and `socket.emit`, events are silently lost.
4. **Long-Lived Socket Session Drift**: Revoking a session (`/auth/logout`, `/auth/logout-all`), revoking tokens (`tokenVersion` increment), or deactivating an employee in Admin does not actively disconnect live sockets.
5. **Missing Real-Time Domain Coverage**:
   - No real-time booking lifecycle events (`booking.created`, `booking.confirmed`, `booking.cancelled`, `booking.expired`, `booking.refund.updated`).
   - No payment events (`payment.pending`, `payment.confirmed`, `payment.failed`, `payment.refund.updated`).
   - No ticket/check-in operational or owner events (`ticket.issued`, `ticket.cancelled`, `ticket.checked_in`, `ticket.scan.rejected`).
   - No administrative events (`branch.*`, `employee.*`, `showtime.*`, `movie.*`).
   - No private rooms (`user:{userId}`, `booking:{bookingId}`, `admin:global`).
   - No persistent User Notification Center API or UI bell across Customer, POS, and Super Admin portals.
6. **Horizontal Scaling Limitation**: In-memory Socket.IO broadcast only reaches clients connected to the same Node.js API process unless backed by a shared pub/sub adapter (`REDIS_URL` / `@socket.io/redis-adapter`) and transactional outbox polling (`FOR UPDATE SKIP LOCKED`).

---

## 3. Proposed Unified Phase 13 Architecture

1. **Database Layer (`packages/database`)**:
   - Add **`realtime_outbox_events`** table (`id`, `event_type`, `schema_version`, `aggregate_type`, `aggregate_id`, `sequence_number`, `branch_id`, `showtime_id`, `user_id`, `booking_id`, `target_rooms`, `payload`, `correlation_id`, `idempotency_key`, `status` [`PENDING` | `PROCESSING` | `DELIVERED` | `FAILED` | `DEAD_LETTER`], `attempts`, `max_attempts`, `next_attempt_at`, `delivered_at`, `failed_at`, `last_error`, `created_at`).
   - Extend **`notifications`** table cleanly with `category`, `message`, `branch_id`, `related_entity_type`, `related_entity_id`, `delivery_status`, `delivery_attempts`, `last_error`, `metadata`, and unique nullable `idempotency_key`.
   - Update [`0011_phase13_realtime_outbox_notifications.sql`](file:///Users/shuvo/Programming/Projects/Scenovix/packages/database/src/migrations/0011_phase13_realtime_outbox_notifications.sql).
2. **Unified `RealtimeModule` (`apps/api/src/modules/realtime/`)**:
   - `RealtimeGateway` (`/realtime` canonical namespace) + thin bridges on `/realtime/seats` and `/realtime/pos` sharing one centralized auth/room/registry core so Phases 7–12 continue working seamlessly alongside the unified `/realtime` gateway.
   - `RealtimeAuthenticationService` (validates JWT signature/issuer/audience/exp/alg, active session, user status, `tokenVersion`, never accepts query string tokens).
   - `RealtimeAuthorizationService` & `RealtimeRoomManager` (server-side checks for `user:{userId}`, `notification:{userId}`, `booking:{bookingId}`, `branch:{branchId}`, `showtime:{showtimeId}`, `admin:global`).
   - `RealtimeConnectionRegistry` & `RealtimePresenceService` (tracks live sockets by `socketId`, `userId`, `sessionId`, `branchIds`, active scanner/pos/customer counts, heartbeat expiry, AND immediate disconnect on session revocation / employee deactivation!).
   - `RealtimeEventPublisher` + `EventOutboxProcessor` (transactional `enqueueOutboxEvent(tx, ...)` inside business DB transactions + non-outbox high-frequency/ephemeral emission where documented + safe batch processing with `FOR UPDATE SKIP LOCKED`, exponential backoff, dead-letter handling, and idempotent delivery tracking).
   - Optional horizontal scaling adapter (`REDIS_URL`): conditionally attaches `@socket.io/redis-adapter` using `ioredis` when `REDIS_URL` is configured, gracefully falling back to in-memory rooms and PostgreSQL outbox durability if Redis is absent or disconnects.
3. **Unified `NotificationCenter` (`apps/api/src/modules/notifications/`)**:
   - `NotificationService`, `NotificationDeliveryAdapterRegistry` (In-App + optional Email/WebPush/SMS honest adapters), `NotificationsController` (`GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`), and real-time `notification.created` / `notification.read` socket pushes to `notification:{userId}` / `user:{userId}`.
4. **Operational Health & Monitoring**:
   - `RealtimeObservabilityService` + staff/admin operational endpoint (`GET /admin/realtime/health` returning connections, outbox pending/dead-letter counts, processing latency, Redis status, notification delivery stats) while keeping `/api/v1/health` minimal and safe for public exposure.
5. **Frontend Unified Real-Time Layer (`apps/web/`)**:
   - `RealtimeProvider` (single authenticated Socket.IO `/realtime` connection per logged-in tab, automatic reconnect + TanStack Query reconciliation, logout/token cleanup, connection badge).
   - `useRealtimeConnection`, `useRealtimeEvent`, `useShowtimeRealtime`, `useBranchRealtime`, `useAdminRealtime`, `useUserNotifications`.
   - `NotificationCenter` UI component embedded in Customer (`CustomerShell` / `PublicHeader`), POS (`PosShell`), and Super Admin (`AdminShell`) portals + Admin Live Activity & Outbox Health view.
