# Phase 12 — Pre-Implementation Audit: Digital Tickets, QR Verification & Entry Check-In

## 1. Existing Schema Audit

- **`tickets` (`packages/database/src/schema/tickets.ts`)**:
  - Already defines `id`, `ticketNumber`, `bookingId`, `bookingSeatId`, `branchId`, `showtimeId`, `seatId`, `qrCodeTokenHash`, `status`, `issuedAt`, `usedAt`, `createdAt`, `updatedAt`.
  - Already enforces `tickets_booking_seat_unique_idx` (`bookingSeatId`), `tickets_ticket_number_unique_idx`, `tickets_qr_hash_unique_idx`, and composite foreign keys (`tickets_booking_branch_fk`, `tickets_booking_showtime_fk`) guaranteeing relational consistency between booking, branch, and showtime.
- **`ticket_checkins` (`packages/database/src/schema/tickets.ts`)**:
  - Already defines `id`, `ticketId`, `branchId`, `scannedBy`, `scannedAt`, `deviceReference`, `createdAt`.
  - Enforces single check-in at the database layer via `ticket_checkins_ticket_unique_idx` (`ticketId`) and composite FK `ticket_checkins_ticket_branch_fk` (`[ticketId, branchId] -> [tickets.id, tickets.branchId]`).
- **`ticket_status` enum (`packages/database/src/schema/enums.ts`)**:
  - Currently `['VALID', 'USED', 'CANCELLED', 'REFUNDED']`. Missing `ISSUED`, `CHECKED_IN`, `EXPIRED`, `VOIDED` needed by the explicit Phase 12 ticket lifecycle.
- **`bookings` & `booking_seats` (`packages/database/src/schema/bookings.ts`, `booking-seats.ts`)**:
  - Multi-seat bookings store one `booking_seats` row per seat with immutable seat snapshots (`seatLabelSnapshot`, `rowLabelSnapshot`, `sectionNameSnapshot`, `categoryNameSnapshot`).
  - `bookings` already carries movie/branch/cinema/screen/showtime snapshots, `channel` (`ONLINE` | `POS`), `customerId` (nullable for walk-in POS guests), `status`, and `paymentStatusSnapshot`.

## 2. Booking Confirmation & Lifecycle Triggers

- **Online Confirmations (`apps/api/src/modules/payments/payment.service.ts`)**:
  - `confirmZeroAmountBooking`: Transitions free/100%-promo `PENDING` booking -> `CONFIRMED` (`PAID`).
  - `reconcilePaymentWithGateway` (shared by return verification and webhooks): Transitions `PENDING` booking -> `CONFIRMED` (`PAID`) when seats are locked/reacquired cleanly.
- **POS Counter Confirmations (`apps/api/src/modules/pos/pos-sales.service.ts`)**:
  - `createPosSale`: Immediate `CASH` (or `0.00` balance) creates booking directly in `CONFIRMED` (`PAID`). Non-cash POS bookings (`CARD`, `BKASH`, `NAGAD`, `SSLCOMMERZ`) settle through `PaymentService.verifyBookingPayment` / webhook reconciliation (`CONFIRMED`).
- **Cancellation & Refunds (`bookings.service.ts`, `payment.service.ts`, `booking-expiration.service.ts`)**:
  - Refunds transition booking -> `REFUND_PENDING` -> `REFUNDED` or `PARTIALLY_REFUNDED`.
  - Partial refunds, unpaid cancellations, and administrative cancellations need coordinated ticket state updates while protecting already `CHECKED_IN` tickets from silently reverting to `ISSUED`.

## 3. Gaps Identified Before Phase 12

1. No ticket issuance service runs when bookings transition to `CONFIRMED`.
2. `tickets` lacks historical snapshot columns, encrypted stable QR credential storage (so customer views/PDF downloads present the identical QR without storing plaintext QR secrets), and revocation fields.
3. No `ticket_status_history` or `ticket_scan_logs` (for auditing both successful check-ins and rejected/duplicate/wrong-branch scans).
4. `branch_settings` has `receiptFooterText` and `metadata`, but no explicit configurable entry-window columns (`entryOpenMinutesBefore`, `entryCloseMinutesAfterStart`, `entryInstructions`).
5. No customer `/account/tickets` pages, QR display component, or downloadable PDF tickets exist.
6. No employee `/pos/scanner` interface, camera QR scanner, manual lookup workflow, or scan history UI exists.

## 4. Target Security & Architecture Design

- **QR Credential Design**:
  - Per-ticket 256-bit cryptographically random URL-safe token (`crypto.randomBytes(32).toString('base64url')`).
  - QR payload encodes URL-safe verification link `${frontendUrl}/ticket/verify/${rawToken}` (plus scanner extracts token cleanly from either full URL or raw credential string).
  - Database `tickets.qr_code_token_hash` stores keyed HMAC-SHA256 hex (`crypto.createHmac('sha256', qrHmacSecret).update(token).digest('hex')`) with `crypto.timingSafeEqual` verification.
  - Database `tickets.qr_code_credential_ciphertext` stores AES-256-GCM ciphertext (`iv:tag:cipher`) keyed from server secret so authenticated ticket owners and authorized POS delivery receive the exact same QR token cleanly while raw tokens never sit unencrypted in columns or logs. Revoking/cancelling/refunding clears or marks credential invalid cleanly.
- **Ticket State Machine**:
  - States: `ISSUED`, `CHECKED_IN`, `CANCELLED`, `REFUNDED`, `EXPIRED`, `VOIDED`.
  - Allowed transitions: `ISSUED -> CHECKED_IN | CANCELLED | REFUNDED | EXPIRED | VOIDED`. Terminal states (`CHECKED_IN`, `CANCELLED`, `REFUNDED`, `EXPIRED`, `VOIDED`) cannot transition back to `ISSUED` or be re-checked-in.
- **Atomic Single-Use Check-In**:
  - `TicketCheckinService.verifyAndCheckIn` runs inside PostgreSQL transaction with `SELECT ... FOR UPDATE` on the ticket row, conditional update `WHERE id = $1 AND status = 'ISSUED'`, and `INSERT INTO ticket_checkins` protected by `ticket_checkins_ticket_unique_idx`. Concurrent duplicate scans produce at most 1 `VALID` check-in; losing transactions log `ALREADY_CHECKED_IN` cleanly to `ticket_scan_logs` without mutating ticket state.
- **Branch Authorization & Entry Policy**:
  - Staff authentication + `BranchAccessService.verifyUserBranchAccess` + `PermissionCode.TicketScan` / `PermissionCode.TicketView` enforced on all POS scanner/manual endpoints. Tickets from another branch return `WRONG_BRANCH` and audit log entry.
  - Entry window evaluates showtime timestamps against branch timezone and `branch_settings` (`entryOpenMinutesBefore`, `entryCloseMinutesAfterStart` or `showtime.endTime`).
- **Offline Policy**:
  - Scanner requires live backend verification; offline network state displays clear banner and blocks local/blind check-ins (`OFFLINE_UNAVAILABLE`), never claiming global duplicate prevention offline.
