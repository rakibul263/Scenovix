# Phase 10 — Pre-Implementation Audit: Booking Engine, Payment Gateway & Lifecycle Architecture

## 1. Existing System Audit Summary

### 1.1 Database Schema (`packages/database/src/schema/`)

- **`bookings` & `booking_status_history`** (`bookings.ts`):
  - Core columns already exist: `id`, `bookingReference` (unique `varchar(32)`), `customerId`, `soldByEmployeeId`, `branchId`, `showtimeId`, `channel` (`ONLINE | POS`), `status` (`booking_status` enum: `'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED' | 'REFUND_PENDING' | 'REFUNDED' | 'FAILED'`), `subtotal`, `discountAmount`, `taxAmount`, `totalAmount` (`numeric(12,2)`), `currency`, `customerNameSnapshot`, `customerEmailSnapshot`, `customerPhoneSnapshot`, `expiresAt`, `confirmedAt`, `cancelledAt`, `createdAt`, `updatedAt`.
  - Composite FK `bookings_showtime_branch_fk` guarantees `bookings.(showtimeId, branchId)` matches `showtimes.(id, branchId)`.
  - `booking_status_history` stores `(bookingId, fromStatus, toStatus, changedByUserId, reason, metadata, createdAt)`.
  - **Existing consumers**: `branch-management.service.ts` checks `status IN ('PENDING', 'CONFIRMED')` to block archiving active branches; `admin-dashboard.service.ts` aggregates revenue on `status = 'CONFIRMED'`.
- **`booking_seats`** (`booking-seats.ts`):
  - Stores `bookingId`, `showtimeId`, `showtimeSeatId`, `seatId`, `seatLabelSnapshot`, `categoryNameSnapshot`, `ticketPrice` (`numeric(12,2)`), `currency`, with composite FKs ensuring referential consistency with both `bookings` and `showtime_seats`.
- **`payments`, `payment_transactions`, `refunds`** (`payments.ts`):
  - `payments`: `bookingId`, `provider`, `paymentMethod` (`CASH | CARD | BKASH | NAGAD | STRIPE | SSLCOMMERZ | OTHER`), `status` (`PENDING | PROCESSING | PAID | FAILED | CANCELLED | PARTIALLY_REFUNDED | REFUNDED`), `amount`, `currency`, `providerReference`, `idempotencyKey` (unique), `paidAt`.
  - `payment_transactions`: `paymentId`, `transactionReference` (unique), `transactionType` (`AUTHORIZATION | CAPTURE | CHARGE | VOID | REFUND`), `status`, `amount`, `currency`, `providerResponseReference`, `metadata`.
  - `refunds`: `paymentId`, `bookingId`, `processedByUserId`, `amount`, `currency`, `reason`, `status` (`PENDING | PROCESSING | SUCCEEDED | FAILED | CANCELLED`), `providerReference`, `processedAt`.
- **`ticket_pricing_rules`, `discounts`, `booking_discounts`** (`pricing.ts`):
  - `ticket_pricing_rules`: supports branch, screenType, showtime, seatCategory, `dayType`, `basePrice`, `categoryAdjustment`, `priority`, `validFrom`, `validUntil`, `isActive`.
  - `discounts`: case-insensitive unique `code`, `branchId`, `discountType` (`FIXED | PERCENTAGE`), `discountValue`, `maxDiscountAmount`, `minBookingAmount`, `usageLimit`, `usageCount`, `perUserLimit`, `validFrom`, `validUntil`, `isActive`.
  - `booking_discounts`: links `bookingId` + `discountId` with `codeSnapshot`, `discountAmount`, `currency`.
- **`branch_settings`** (`branches.ts`):
  - Already holds `defaultHoldDurationSeconds`, `maxSeatsPerBooking`, `taxRatePercent` (`numeric(5,2)`), `serviceFeeAmount` (`numeric(10,2)`), `metadata`.
- **`showtime_seats` & `seat_holds`** (`inventory.ts`):
  - Partial unique index `seat_holds_active_showtime_seat_unique_idx` enforces at most one non-released hold per `(showtime_id, seat_id)`.
  - `inventory_idempotency_keys` enforces unique `(actor_user_id, operation, idempotency_key)` with canonical `request_hash` and stored response JSON.
  - `SeatStateMachineService` restricts `HELD -> ['AVAILABLE', 'SOLD']`.
- **`notifications` & `audit_logs`**:
  - `notifications` table supports `EMAIL | SMS | IN_APP | PUSH` per `userId`, `type`, `title`, `payload`, `sentAt`.
  - `MailService` (`apps/api/src/modules/notifications/mail.service.ts`) handles honest SMTP configuration checks without leaking tokens.
  - `AuditService` (`apps/api/src/modules/audit/audit.service.ts`) persists sanitized `beforeState`/`afterState` to `audit_logs` with sensitive key redaction.

### 1.2 Authentication, Permissions & Frontend Integration

- `CUSTOMER` role holds `booking.create`, `booking.view`, `booking.cancel`, `seating.view`, `movie.view`, `branch.view`, `ticket.view`.
- Super Admin & Branch Manager hold `payment.view`, `payment.refund`, `booking.view`, `booking.manage`.
- `apps/web/components/seat-map/seat-selection-experience.tsx` stops at a temporary hold ready banner ("Continue to Booking Summary").
- `apps/web/app/account/page.tsx` currently renders an honest empty placeholder ("No bookings available yet"), and `/account/bookings` does not yet exist.

---

## 2. Gaps Identified for Phase 10

1. **Enum & Snapshot Extensions**:
   - Add `PARTIALLY_REFUNDED` to `booking_status`, add `EXPIRED` and `REFUND_PENDING` to `payment_status`.
   - Extend `bookings` with `holdGroupId`, `serviceFeeAmount`, `paymentStatusSnapshot`, historical display snapshots (`movieIdSnapshot`, `movieTitleSnapshot`, `posterUrlSnapshot`, `branchNameSnapshot`, `branchTimezoneSnapshot`, `cinemaNameSnapshot`, `screenNameSnapshot`, `layoutVersionIdSnapshot`, `showtimeStartSnapshot`, `showtimeEndSnapshot`, `priceBreakdownSnapshot`, `cancellationPolicySnapshot`), and late-payment reconciliation tracking (`requiresManualReview`, `reconciliationNote`).
   - Add unique partial index on `bookings(hold_group_id)` where `hold_group_id IS NOT NULL AND status NOT IN ('FAILED', 'EXPIRED', 'CANCELLED')` to prevent duplicate live bookings per hold at DB constraint level.
   - Extend `booking_seats` with `rowLabelSnapshot`, `sectionNameSnapshot`, and `unitPriceSnapshot`.
   - Extend `discounts` with optional `movieId` and `showtimeId` restriction FKs.
   - Add `payment_webhook_events` table with unique `(provider, event_key)` and raw/redacted processing state for webhook/IPN replay defense.
   - Add `bookingId` reference cleanly onto `refunds.idempotencyKey` (unique when set) so refund requests are idempotent.
2. **Authoritative Pricing & Promo Engine**: Currently pricing is computed at `showtime_seats` init; runtime `dayType` rules, branch `serviceFeeAmount`/`taxRatePercent`, and concurrent transactional promo code validation (`discounts`) need full implementation.
3. **Booking Creation & Expiration Engine**: Atomic transaction converting `ACTIVE` `seat_holds` -> `CONSUMED` (`bookingId` linked) while keeping `showtime_seats` locked as `HELD` (`bookingId` linked) until verified payment confirmation (`SOLD`) or safe expiry/cancellation (`AVAILABLE`).
4. **Payment Gateway Abstraction + SSLCOMMERZ v4 + Deterministic Sandbox**:
   - Abstract `PaymentGatewayAdapter` + `PaymentProviderRegistry`.
   - Official **SSLCOMMERZ v4** adapter supporting session initiation (`POST /gwprocess/v4/api.php`), MD5 `verify_sign`/`verify_key` IPN validation, server-side `validationserverAPI.php` check, and `merchantTransIDvalidationAPI.php` refund initiation (both Sandbox `sandbox.sslcommerz.com` and Live `securepay.sslcommerz.com` via env credentials).
   - Non-production `SandboxTestPaymentProvider` for deterministic E2E testing without external credentials or real money.
5. **Customer Checkout, Return Handling & Account Bookings UI**:
   - `/checkout/[bookingId]`, `/payment/return`, `/payment/success`, `/payment/failed`, `/payment/pending`, `/account/bookings`, `/account/bookings/[bookingId]`, plus `/payment/sandbox-gateway` (active strictly for non-production sandbox test mode).

---

## 3. State Machines & Transitions

### 3.1 Booking State Machine (`booking_status`)

Permitted transitions enforced exclusively by `BookingStateMachineService`:

- `(initial)` -> `PENDING` (awaiting payment)
- `PENDING` -> `CONFIRMED` | `FAILED` | `EXPIRED` | `CANCELLED`
- `FAILED` -> `CONFIRMED` (late verified payment reconciliation if seats remain acquirable) | `CANCELLED` | `EXPIRED`
- `EXPIRED` -> `CONFIRMED` (late verified payment reconciliation ONLY if all seats reacquired atomically)
- `CONFIRMED` -> `CANCELLED` | `REFUND_PENDING`
- `REFUND_PENDING` -> `PARTIALLY_REFUNDED` | `REFUNDED` | `CONFIRMED` (if refund failed and booking stays active)

### 3.2 Payment State Machine (`payment_status`)

Permitted transitions enforced by `PaymentStateMachineService`:

- `(initial)` -> `PENDING`
- `PENDING` -> `PROCESSING` | `PAID` | `FAILED` | `CANCELLED` | `EXPIRED`
- `PROCESSING` -> `PAID` | `FAILED` | `CANCELLED` | `EXPIRED`
- `PAID` -> `REFUND_PENDING` | `PARTIALLY_REFUNDED` | `REFUNDED`
- `REFUND_PENDING` -> `PARTIALLY_REFUNDED` | `REFUNDED` | `PAID` (on refund failure)

---

## 4. Inventory Transition & Late-Payment Policy

1. **Seat Hold Created (Phase 7/9)**: `seat_holds.status = 'ACTIVE'`, `showtime_seats.status = 'HELD'`, `bookingId = NULL`.
2. **Booking Created (`PENDING`)**: Inside one row-locked transaction:
   - `seat_holds` transitions `ACTIVE -> CONSUMED` (`consumedAt = NOW()`, `releasedAt = NOW()`, `bookingId = booking.id`).
   - `showtime_seats` stays `HELD` and sets `bookingId = booking.id`, keeping seats completely off-limits to other customers and immune to `HoldExpirationService`.
3. **Payment Verified (`PAID`) before Expiry (normal flow)**:
   - Transaction locks `bookings` (`FOR UPDATE`) and `showtime_seats` (`FOR UPDATE`).
   - Validates amount & currency match in exact decimal minor units.
   - `showtime_seats` transitions `HELD -> SOLD` (`version + 1`), bumps `showtimes.inventoryVersion`, `bookings` -> `CONFIRMED`, emits `seat.sold` Socket.IO event post-commit.
4. **Pending Booking Expires / Payment Cancelled**:
   - `BookingExpirationService` polls `bookings` (`status = 'PENDING' AND expiresAt <= NOW()`) with `FOR UPDATE SKIP LOCKED`.
   - Before expiring, if an active `PROCESSING` provider payment has a `providerReference` and provider supports query, checks status first!
   - Otherwise marks `bookings.status = 'EXPIRED'` (or customer-initiated unpaid `CANCELLED`), marks `PENDING/PROCESSING` payments `EXPIRED/CANCELLED`, and atomically restores `showtime_seats` still marked `HELD AND bookingId = booking.id` back to `AVAILABLE` (`bookingId = NULL`), emitting `seat.released` post-commit.
5. **Payment Fails (`FAILED` during initiation or gateway decline)**:
   - Payment becomes `FAILED`. Booking transitions `PENDING -> FAILED` if no retry attempt remains active, or stays payable within booking expiry if customer retries payment initiation with a fresh attempt/idempotency key. If customer abandons or booking transitions `FAILED` cleanly on terminal gateway decline/cancellation when policy releases seats, seats are restored ONLY when no live retry holds them; explicit expiry (`expiresAt`) always reclaims unconfirmed seats.
     -Wait: Cleanest single policy: keep `PENDING` booking retryable until `expiresAt` (or customer clicks "Cancel Booking & Release Seats"), and transition `showtime_seats` back to `AVAILABLE` upon `EXPIRED` or `CANCELLED` (or after `FAILED` terminal state once released). Wait: if a gateway explicitly returns `FAILED` / `CANCELLED`, marking the booking `FAILED` (if cancelled/declined) vs allowing retry before expiry: let's support **both** clearly — gateway `FAILED`/`CANCELLED` keeps booking retryable ONLY if user initiates a new payment before `expiresAt`, OR marks booking `FAILED`/`CANCELLED` and releases seats ONLY when explicitly cancelled or expired! Even cleaner: when a gateway returns `FAILED`, transition _attempt/payment_ to `FAILED`, keep booking `PENDING` until customer explicitly cancels (`PENDING -> CANCELLED`, releasing seats immediately) OR expiry worker expires it (`PENDING -> EXPIRED`, releasing seats), OR if gateway status indicates unrecoverable booking failure / cancellation, record clearly. And if verification sees an already-failed payment when retrying or checking `FAILED` -> `CONFIRMED`, follow late-payment reconciliation!
6. **Late Verified Payment after Booking `EXPIRED` / `FAILED`**:
   - If ALL seats of the booking in `showtime_seats` are still `AVAILABLE` (and showtime hasn't passed/cancelled): reacquire them (`AVAILABLE -> SOLD` with `bookingId`), confirm booking (`EXPIRED -> CONFIRMED`), record audit + notification.
   - If ANY seat is already `HELD`, `SOLD`, `BLOCKED`, or `UNAVAILABLE`: **never double-book**! Mark `payment.status = 'PAID'`, flag booking `requiresManualReview = true`, record `reconciliationNote`, emit high-priority audit log (`LATE_PAYMENT_SEAT_CONFLICT`), notify customer + trigger automatic refund initiation if supported or queue refund review.

---

## 5. Transaction Boundaries & Failure Recovery

- Every critical operation (`createBookingFromHold`, `confirmVerifiedPayment`, `failOrCancelPayment`, `expireOverdueBookings`, `requestCancellationOrRefund`, `processWebhookEvent`) runs inside PostgreSQL `db.transaction` with deterministic `ORDER BY seat_id` row locking (`FOR UPDATE`), integer minor-unit decimal math, `inventory_idempotency_keys` / `payment_webhook_events` deduplication, and post-commit audit/notification/Socket.IO side effects (notification/mail failures never roll back a committed payment verification).
