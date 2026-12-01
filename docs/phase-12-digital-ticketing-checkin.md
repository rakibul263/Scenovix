# Scenovix Phase 12 — Digital Tickets, Secure QR Verification & Atomic Cinema Entry Check-In

## 1. Architecture Overview

Phase 12 establishes unified single-use digital ticketing across both **ONLINE** bookings (`PaymentService`) and **POS** counter sales (`PosSalesService`). Every confirmed booking atomically issues **one unique digital ticket per booked seat** inside the PostgreSQL confirmation transaction (`TicketIssuanceService.issueTicketsForBookingWithinTx`), backed by idempotent unique constraints (`tickets.booking_seat_id`) and irreversible entry check-in state transitions (`tickets.status = 'ISSUED' -> 'CHECKED_IN'`).

## 2. Database Schema & Migrations

Migration [`0010_phase12_digital_tickets.sql`](file:///Users/shuvo/Programming/Projects/Scenovix/packages/database/src/migrations/0010_phase12_digital_tickets.sql) extends the Phase 2 skeleton:

- **`ticket_status` enum**: `ISSUED`, `CHECKED_IN`, `CANCELLED`, `REFUNDED`, `EXPIRED`, `VOIDED`
- **`ticket_verification_method` enum**: `QR`, `MANUAL`
- **`ticket_scan_result` enum**: `VALID`, `ALREADY_CHECKED_IN`, `CANCELLED`, `REFUNDED`, `EXPIRED`, `VOIDED`, `INVALID`, `WRONG_BRANCH`, `NOT_YET_VALID`, `SHOWTIME_CLOSED`
- **`branch_settings`**: adds `entry_open_minutes_before` (default `45`), `entry_close_minutes_after_start` (nullable), and `entry_instructions`
- **`tickets`**: stores booking/seat/showtime/branch snapshots, `qr_code_token_hash`, `qr_code_credential_ciphertext`, check-in metadata (`used_at` / `checkedInAt`, `checked_in_by_user_id`, `checked_in_terminal_id`), revocation timestamps, and composite foreign keys (`tickets_booking_branch_fk`, `tickets_booking_showtime_fk`)
- **`ticket_checkins`**: single-use check-in ledger enforced by `ticket_checkins_ticket_unique_idx` (`UNIQUE(ticket_id)`)
- **`ticket_status_history`**: append-only lifecycle transition log
- **`ticket_scan_logs`**: branch-scoped audit trail of every approved and rejected verification attempt (never storing raw QR credentials or customer PII)

## 3. Cryptographic QR Design & Security Controls

Implemented in [`ticket-credential.service.ts`](file:///Users/shuvo/Programming/Projects/Scenovix/apps/api/src/modules/tickets/ticket-credential.service.ts):

1. **High-Entropy Token**: 256-bit cryptographically random URL-safe credential (`randomBytes(32).toString('base64url')`).
2. **QR Verification Payload**: `${NEXT_PUBLIC_APP_URL}/ticket/verify/${rawToken}`.
3. **Database Verification Index (`qr_code_token_hash`)**: Keyed HMAC-SHA256 digest (`TICKET_QR_HMAC_SECRET`) verified with constant-time comparison (`crypto.timingSafeEqual`).
4. **Encrypted Credential Storage (`qr_code_credential_ciphertext`)**: AES-256-GCM encrypted payload (`TICKET_QR_ENCRYPTION_SECRET`) decrypted only for authorized ticket views and PDF downloads while status is `ISSUED`; cleared (`NULL`) and `credential_revoked_at` stamped on cancellation, refund, expiration, or voiding.
5. **PII Redaction**: Public verification (`/api/v1/public/tickets/verify/:token`), PDF tickets, notifications, scan logs, and audit logs never expose raw QR credentials or unrequested customer contact details.

## 4. Issuance, Revocation & Atomic Check-In Guarantees

- **Idempotent Issuance**: Issuing runs inside the same DB transaction confirming a booking (`PaymentService.confirmZeroAmountBooking`, `PaymentService.reconcilePaymentWithGateway`, `PosSalesService.createPosSale`) using `ON CONFLICT (booking_seat_id) DO NOTHING`. Webhook replays never mint duplicate tickets.
- **Revocation & Refund Guard**: Pending cancellations (`BookingsService.cancelUnpaidBooking`) and full verified refunds (`PaymentService.requestRefund`) atomically mark unredeemed `ISSUED` tickets as `CANCELLED` / `REFUNDED` and wipe `qr_code_credential_ciphertext`. Customer self-service refunds are blocked (`409 CONFLICT`) once any ticket on the booking is `CHECKED_IN`.
- **Atomic Single-Use Check-In**: `TicketVerificationService.executeVerification` locks the target `tickets` row (`SELECT ... FOR UPDATE`), validates branch isolation (`WRONG_BRANCH`), terminal branch membership, ticket/booking/showtime status, and configurable entry window (`evaluateShowtimeEntryWindow`), then performs a conditional `UPDATE tickets SET status = 'CHECKED_IN' ... WHERE id = $1 AND branch_id = $2 AND status = 'ISSUED'` paired with `ticket_checkins` insert and `ticket_status_history` append.
- **No Offline Check-Ins**: Offline scanners in the UI clearly display `"Scanner Offline — Check-In Blocked"` and disable verification requests rather than queuing potentially conflicting offline check-ins.

## 5. Backend API Endpoints

- **Customer** (`RoleCode.Customer`, ownership enforced):
  - `GET /api/v1/customer/tickets`
  - `GET /api/v1/customer/tickets/booking/:bookingId`
  - `GET /api/v1/customer/tickets/:ticketId`
  - `GET /api/v1/customer/tickets/:ticketId/pdf` (`application/pdf` via `pdfkit` + `qrcode`)
- **Public Verification** (`@Public()`, rate-limited, zero PII):
  - `GET /api/v1/public/tickets/verify/:token`
- **Employee / POS Entry Operations** (branch-scoped + RBAC):
  - `POST /api/v1/pos/tickets/verify` (`PermissionCode.TicketScan`)
  - `POST /api/v1/pos/tickets/verify-manual` (`PermissionCode.TicketScan`)
  - `GET /api/v1/pos/tickets/lookup` (`PermissionCode.TicketView`)
  - `GET /api/v1/pos/tickets/scan-logs` (`PermissionCode.TicketHistoryView`)
  - `POST /api/v1/pos/tickets/:ticketId/void` (`PermissionCode.TicketVoid`)
  - `GET /api/v1/pos/tickets/entry-policy/:branchId` (`PermissionCode.SettingsView`)
  - `PUT /api/v1/pos/tickets/entry-policy/:branchId` (`PermissionCode.SettingsManage`)

## 6. Frontend Routes & Environment Variables

- **Customer UI**: `/account/tickets`, `/account/tickets/[ticketId]`, `/account/bookings/[bookingId]` (embedded `<DigitalTicketCard>` with canvas `<QrCodeMatrix>`, Print CSS, and PDF download), `/payment/success` CTA, and `/ticket/verify/[token]`
- **Staff Scanner UI**: `/pos/scanner` (`CameraQrScanner` via `jsqr` + `getUserMedia` + token fallback + Web Audio tone), `/pos/scanner/manual` (lookup + manual check-in + void), `/pos/scanner/history` (paginated scan audit logs), `/pos/settings` (Cinema Entry Window Policy)
- **Environment Variables** (`.env.example`):
  - `TICKET_QR_HMAC_SECRET` (optional in dev; minimum 32 chars in production)
  - `TICKET_QR_ENCRYPTION_SECRET` (optional in dev; minimum 32 chars in production)
