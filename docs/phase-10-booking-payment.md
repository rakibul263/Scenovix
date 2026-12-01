# Phase 10 — Booking Engine, Payment Gateway & Lifecycle Management

## 1. Architecture Summary

Phase 10 connects Phase 9 seat selection and temporary holds into a transactional, server-authoritative booking creation, payment gateway integration, independent verification, webhook processing, expiration, late-payment reconciliation, refund foundation, audit logging, and customer booking history workflow:

```
Movie -> Branch -> Showtime -> Seat Map & Hold -> Booking Creation (PENDING)
  -> Payment Initiation (PROCESSING) -> Gateway Redirect -> Server Verification / IPN Webhook
  -> Booking Confirmed (CONFIRMED + showtime_seats SOLD)
  -> Customer Confirmation & Account Bookings History
```

**Scope Boundary**: QR ticket generation, scanning, entry check-in, POS cashier shifts, and financial BI remain deferred to later phases.

---

## 2. Booking Lifecycle & State Machine

Implemented in `BookingStateMachineService` (`apps/api/src/modules/bookings/booking-state-machine.service.ts`) backed by PostgreSQL `booking_status` enum and immutable audit trail rows in `booking_status_history`:

- `null` -> `PENDING` (created strictly from an active customer-owned `seat_holds` group)
- `PENDING` -> `CONFIRMED` | `FAILED` | `EXPIRED` | `CANCELLED`
- `FAILED` -> `CONFIRMED` (late verified payment if seats remain acquirable) | `EXPIRED` | `CANCELLED`
- `EXPIRED` -> `CONFIRMED` (late verified payment ONLY if all booking seats are still `AVAILABLE` and showtime has not started/cancelled)
- `CONFIRMED` -> `CANCELLED` | `REFUND_PENDING` | `PARTIALLY_REFUNDED` | `REFUNDED`
- `REFUND_PENDING` -> `PARTIALLY_REFUNDED` | `REFUNDED` | `CONFIRMED` (reverted if provider refund fails)

Client callers cannot pass arbitrary booking status transitions; every status mutation runs inside a database transaction and appends a `booking_status_history` entry recording `fromStatus`, `toStatus`, `actorType`, `changedByUserId`, `reason`, and `correlationId`.

---

## 3. Payment Lifecycle & State Machine

Implemented in `PaymentStateMachineService` (`apps/api/src/modules/payments/payment-state-machine.service.ts`):

- `null` -> `PENDING` | `PROCESSING`
- `PENDING` -> `PROCESSING` | `PAID` | `FAILED` | `CANCELLED` | `EXPIRED`
- `PROCESSING` -> `PAID` | `FAILED` | `CANCELLED` | `EXPIRED`
- `PAID` -> `REFUND_PENDING` | `PARTIALLY_REFUNDED` | `REFUNDED`
- `REFUND_PENDING` -> `PARTIALLY_REFUNDED` | `REFUNDED` | `PAID`

Browser return query parameters (such as `?outcome=success`) never confirm payment. `/payment/return` immediately triggers `POST /api/v1/customer/bookings/:bookingId/payment/verify`, which queries the gateway adapter server-side and validates amount and currency in exact integer minor units (`decimalAmountsEqual`).

---

## 4. Hold-to-Booking Conversion & Inventory Transition Policy

1. **Booking Creation (`BookingsService.createBookingFromHold`)**:
   - Acquires `FOR UPDATE` row locks on `seat_holds` and `showtime_seats` in sorted `seatId` order to guarantee deadlock freedom.
   - Verifies customer ownership (`customerId` / `actorUserId`), unexpired `expiresAt > dbNow`, matching `showtimeId`, active branch/movie/showtime status (`startTime > dbNow`), and `HELD` seat inventory state.
   - Persists immutable historical snapshots on `bookings` (`bookingReference` `SCX-XXXXXX-XXXX`, `movieTitleSnapshot`, `branchNameSnapshot`, `branchTimezoneSnapshot`, `cinemaNameSnapshot`, `screenNameSnapshot`, `layoutVersionIdSnapshot`, `showtimeStartSnapshot`, `showtimeEndSnapshot`, `priceBreakdownSnapshot`, `cancellationPolicySnapshot`) and `booking_seats` (`seatLabelSnapshot`, `rowLabelSnapshot`, `sectionNameSnapshot`, `categoryNameSnapshot`, `unitPriceSnapshot`, `ticketPrice`).
   - Transitions `seat_holds` `ACTIVE -> CONSUMED` (`bookingId` linked, `consumedAt` and `releasedAt` recorded), while keeping `showtime_seats.status = 'HELD'` and setting `showtime_seats.bookingId = booking.id` so seats remain completely off-limits to other guests and immune to `HoldExpirationService` during payment.
   - Protected by both `InventoryIdempotencyService` (`BOOKING_CREATE`) and partial unique index `bookings_active_hold_group_unique_idx`.

2. **Payment Verification Success**:
   - Transitions `showtime_seats` `HELD -> SOLD`, increments `version` and `showtimes.inventoryVersion`, marks `bookings.status = 'CONFIRMED'`, and emits Socket.IO `seat.sold` strictly after transaction commit.

3. **Unpaid Cancellation / Pending Expiration (`BookingExpirationService`)**:
   - Polls `bookings` (`status = 'PENDING' AND expiresAt <= NOW()`) safely across multiple workers via `FOR UPDATE SKIP LOCKED`.
   - Before expiring a booking with a `PROCESSING` payment row, performs a server-to-server gateway verification pre-check so an already-settled transaction confirms instead of prematurely releasing seats.
   - If genuinely unpaid/expired, transitions `bookings -> EXPIRED` (or `CANCELLED`), restores `showtime_seats` bound to `bookingId` (`HELD -> AVAILABLE`), clears `bookingId`, and emits Socket.IO `seat.hold.expired` / `seat.released` post-commit.

4. **Late-Payment Reconciliation Policy**:
   - If a verified `PAID` webhook/verification arrives after a booking became `EXPIRED` or `FAILED`:
     - Locks target `showtime_seats` rows. If **all** seats remain `AVAILABLE` and showtime is still open, atomically reacquires seats (`SOLD`), sets `bookings.status = 'CONFIRMED'`, records `reconciliationNote`, and logs audit `LATE_PAYMENT_REACQUIRED`.
     - If **any** seat was already held or sold by another guest, **never double-books**: preserves `payment.status = 'PAID'`, marks `bookings.requiresManualReview = true`, inserts a `PENDING` refund row (`late-conflict-refund:${payment.id}`), records `LATE_PAYMENT_SEAT_CONFLICT_MANUAL_REVIEW` audit log, and dispatches `LATE_PAYMENT_CONFLICT` notification.

---

## 5. Server-Side Pricing & Exact Decimal Arithmetic

Implemented in `packages/shared/src/utils/money.utils.ts` and `BookingPricingService` (`apps/api/src/modules/bookings/booking-pricing.service.ts`):

- **Zero IEEE-754 Floating Point**: All monetary calculations run in integer `BigInt` minor units (`parseDecimalToMinorUnits`, `computePercentageMinorUnits` with half-up rounding, `formatMinorUnitsToDecimal`).
- **Rule & Promo Validation**:
  - Reads authoritative `showtime_seats.price` and evaluates schedule-specific `ticket_pricing_rules` (`WEEKDAY`/`WEEKEND` + `MORNING`/`MATINEE`/`EVENING`/`LATE_NIGHT` computed in the branch's IANA timezone).
  - Validates `discounts` promo codes (`isActive`, `validFrom`/`validUntil`, `branchId`, `movieId`, `showtimeId`, `minBookingAmount`, `usageLimit`, `perUserLimit`, `maxDiscountAmount`) with `FOR UPDATE` locking and atomic `usage_count < usage_limit` increment inside transaction.
  - Reads `serviceFeeAmount` and `taxRatePercent` strictly from `branch_settings` (`0.00` unless configured).

---

## 6. Payment Provider Abstraction & Bangladesh Support

`PaymentGatewayAdapter` (`apps/api/src/modules/payment-providers/payment-provider.interface.ts`) isolates gateway protocols behind `PaymentProviderRegistryService`:

1. **`SslcommerzPaymentProvider`** (`apps/api/src/modules/payment-providers/sslcommerz.provider.ts`):
   - **Verified Official Capabilities** (SSLCOMMERZ v4 API):
     - Supports `BDT`/`USD` checkout across **Cards (Visa/Mastercard/Amex), bKash, Nagad, Rocket, Upay, and Internet Banking**.
     - Session Initiation (`POST /gwprocess/v4/api.php` on `sandbox.sslcommerz.com` or `securepay.sslcommerz.com`).
     - Callback/IPN MD5 Hash Verification (`verify_sign` + sorted `verify_key` + `MD5(store_passwd)`).
     - Server-side Order Validation (`GET /validator/api/validationserverAPI.php` with `val_id`).
     - Programmatic Refund API (`GET /validator/api/merchantTransIDvalidationAPI.php` using `bank_tran_id` + `refund_amount` + `refund_trans_id`).
   - **Credential Status Note**: Live SSLCOMMERZ credentials were **not** provided in this environment; live production SSLCOMMERZ charges were not executed.

2. **`SandboxTestPaymentProvider`** (`apps/api/src/modules/payment-providers/sandbox-test.provider.ts`):
   - Non-production deterministic test adapter (`PAYMENT_PROVIDER=sandbox_test`, rejected at boot when `NODE_ENV=production`).
   - Supports `/payment/sandbox-gateway` simulation (`SUCCESS`, `FAILED`, `CANCELLED`, `PENDING`), HMAC-SHA256 webhook signatures (`X-Scenovix-Signature`), verification checks, amount-tampering simulation, and refund workflow testing without real funds.

---

## 7. Security, Idempotency & Webhooks

- **Idempotency**:
  - Actor-scoped operations (`BOOKING_CREATE`, `PAYMENT_INITIATE`, refund requests) enforce `Idempotency-Key` uniqueness + canonical `requestHash` comparison via `inventory_idempotency_keys` and `refunds.idempotency_key`. Reused keys with changed payloads return `409 Conflict`.
- **Webhook Deduplication & Verification**:
  - `payment_webhook_events` enforces unique `(provider, event_key)`, stores only redacted payloads, rejects invalid signatures with `401 Unauthorized` + audit log, handles duplicate deliveries idempotently without re-applying state or inventory mutations, and reconciles via server-side gateway verification.
- **Zero `localStorage` Token Leakage**:
  - Frontend checkout/payment/history pages rely exclusively on existing in-memory JWT + HttpOnly refresh cookie session management.

---

## 8. Customer API Contracts & Routes

### Backend Endpoints (`apps/api`)

- `POST /api/v1/customer/bookings/quote`
- `POST /api/v1/customer/bookings`
- `GET /api/v1/customer/bookings`
- `GET /api/v1/customer/bookings/:bookingId`
- `POST /api/v1/customer/bookings/:bookingId/cancel`
- `GET /api/v1/customer/checkout-options`
- `POST /api/v1/customer/bookings/:bookingId/payment`
- `POST /api/v1/customer/bookings/:bookingId/payment/verify`
- `GET /api/v1/customer/bookings/:bookingId/payment-status`
- `POST /api/v1/customer/bookings/:bookingId/refunds`
- `POST /api/v1/payments/webhooks/:provider` (`@Public()`)
- `GET` / `POST /api/v1/payments/return/:provider` (`@Public()`)
- `GET` / `POST /api/v1/payments/cancel/:provider` (`@Public()`)
- `POST /api/v1/payments/sandbox/:providerReference/complete` (`@Public()`, non-production `sandbox_test` only)
- `GET /api/v1/admin/bookings/:bookingId` & `POST /api/v1/admin/bookings/:bookingId/refunds`

### Frontend Routes (`apps/web`)

- `/checkout/[bookingId]`
- `/payment/sandbox-gateway`
- `/payment/return`
- `/payment/success`
- `/payment/failed`
- `/payment/pending`
- `/account/bookings`
- `/account/bookings/[bookingId]`

---

## 9. Environment Variables & Migration

Added to `.env.example` & validated in `apps/api/src/config/env.validation.ts`:

- `PAYMENT_PROVIDER` (`sslcommerz | sandbox_test | none`)
- `BOOKING_PENDING_TTL_SECONDS` (default `900`)
- `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_SANDBOX`
- `SANDBOX_PAYMENT_WEBHOOK_SECRET` (non-production optional)

Generated & verified Drizzle SQL migration:

- `packages/database/src/migrations/0008_phase10_booking_payment.sql`

---

## 10. Verification Commands & Known Limitations

- Formatting, lint, typecheck, unit tests, backend E2E, production build, and Playwright browser E2E:
  ```bash
  pnpm format:check
  pnpm typecheck
  pnpm lint
  pnpm --filter @scenovix/web test
  pnpm --filter @scenovix/api test
  pnpm --filter @scenovix/api test:e2e
  pnpm build
  pnpm --filter @scenovix/web test:e2e
  ```
- **Known Limitations**:
  - Live SSLCOMMERZ merchant credentials were not present during implementation; live HTTP calls against `securepay.sslcommerz.com` or `sandbox.sslcommerz.com` remain unverified until merchant credentials are supplied in `.env`.
  - Email confirmations via `MailService` defer cleanly to in-app `notifications` rows when SMTP credentials are unconfigured (`emailTransportConfigured: false`).
