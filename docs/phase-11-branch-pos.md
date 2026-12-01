# Phase 11 — Multi-Branch POS System, Counter Sales & Cashier Management

## 1. Architecture Summary

Phase 11 implements Scenovix's multi-branch counter Point of Sale (POS) platform while preserving strict shared-inventory guarantees across Online and Counter sales:

- **Single Shared Inventory & Booking Engine**: Both `ONLINE` and `POS` bookings operate against the exact same `showtime_seats`, `seat_holds`, `bookings`, `booking_seats`, `payments`, and `refunds` PostgreSQL tables and reuse `SeatLockingService`, `SeatHoldService`, `BookingPricingService`, `BookingsService`, `PaymentService`, and `SeatRealtimeService`.
- **Database Schema & Migration**: Added `0009_phase11_pos_operations.sql` extending `pos_terminals` (`allow_concurrent_shifts`, `printer_config`, `device_metadata`), `cashier_shifts` (method-segmented sales totals, `cash_adjustments_total`, `transaction_count`, approval metadata, single-active-shift partial unique index `cashier_shifts_employee_open_unique_idx`), `bookings` (`receipt_number`, `terminal_id`, `cashier_shift_id`, `pos_notes`), `payments` (`cashier_shift_id`, `terminal_id`, `collected_by_employee_id`, `amount_tendered`, `change_given`), plus new `pos_cash_adjustments` and `pos_receipt_prints` tables.
- **Branch Isolation & RBAC**: Added 16 granular `pos.*` permissions (`PermissionCode`) seeded across `SUPER_ADMIN`, `BRANCH_MANAGER`, `BRANCH_SUPERVISOR`, `CASHIER`, and `TICKET_OPERATOR`. All POS endpoints derive branch membership server-side via `PosAccessService` and `BranchAccessService`.

## 2. Backend Modules (`apps/api/src/modules/pos/`)

- `PosTerminalsController` & `PosTerminalsService`: List, register, update, enable/disable branch terminals and record heartbeats (`/api/v1/pos/terminals`).
- `PosShiftsController` & `PosShiftsService`: Open cashier shifts with starting float, record drawer cash adjustments (`PAID_IN`, `PAID_OUT`, `SAFE_DROP`), compute exact minor-unit expected cash balance, close shifts with `cash_reconciliations`, and enforce supervisor approval while blocking self-approval (`/api/v1/pos/shifts`).
- `PosSalesController` & `PosSalesService`:
  - `GET /api/v1/pos/dashboard`: Real aggregated daily branch sales, ticket counts, active shift drawer, upcoming showtimes, recent sales.
  - `GET /api/v1/pos/showtimes`: Branch showtimes with live `AVAILABLE` / `HELD` / `SOLD` seat counters.
  - `POST /api/v1/pos/sales/quote`: Reuses `BookingPricingService` (including walk-in promos without requiring a registered `customerId`).
  - `POST /api/v1/pos/sales`: Idempotent counter sale creation (`Idempotency-Key`), requiring active terminal + open cashier shift in the same branch; settles `CASH` immediately with exact `BigInt` tender/change math, or initiates configured card/MFS gateway flows (`CARD`, `BKASH`, `NAGAD`, `SSLCOMMERZ`).
  - `POST /api/v1/pos/sales/:bookingId/verify-payment`, `cancel`, `refund`: Gateway verification, unpaid cancellation releasing seats, and cash/gateway refunds updating drawer accountability.
- `PosReceiptsController` & `PosReceiptsService`: Thermal/page receipt payload & copy tracking (`/api/v1/pos/receipts/:bookingId`, `POST /api/v1/pos/receipts/:bookingId/print`), requiring `pos.receipts.reprint` for copies > 1 and writing `audit_logs` + `pos_receipt_prints`.
- `PosReportsController` & `PosReportsService`: Date-filtered branch aggregations by payment method, movie, showtime, cashier, terminal, reconciliations, and CSV download (`/api/v1/pos/reports`, `/api/v1/pos/reports/export`).
- `PosRealtimeGateway` & `PosRealtimeService`: Authenticated `/realtime/pos` Socket.IO namespace emitting post-commit `pos.shift.updated`, `pos.sale.created`, `pos.sale.cancelled`, `pos.sale.refunded`, `pos.receipt.printed`, and `pos.reconciliation.updated` events inside `branch:<branchId>` rooms.

## 3. Branch POS Frontend (`apps/web/app/pos/` & `apps/web/components/pos/`)

- **Dedicated POS Shell (`/pos/*`)**: Responsive branch POS sidebar, header with branch currency/timezone, live active shift drawer summary, network online/offline status indicator (disabling inventory mutations offline), and Socket.IO `/realtime/pos` status.
- **Routes Implemented**:
  - `/pos/dashboard`, `/pos/showtimes`, `/pos/sales/new`, `/pos/sales`, `/pos/sales/[saleId]`
  - `/pos/bookings`, `/pos/bookings/[bookingId]`
  - `/pos/shifts`, `/pos/shifts/open`, `/pos/shifts/[shiftId]`, `/pos/reconciliation`
  - `/pos/receipts`, `/pos/reports`, `/pos/terminal`, `/pos/settings`, `/pos/profile`
- **Printable Receipts (`@media print`)**: Monochrome-friendly thermal (`80mm` / `58mm`) and `A4` receipt formatting via browser print stylesheets (`apps/web/styles/globals.css`). Direct USB ESC/POS hardware spoolers are outside built-in browser print without a local bridge.

## 4. Operational Scope Boundaries

- Physical USB/Bluetooth ESC/POS thermal driver hardware spooling and live real-money gateway credentials are not bundled (`PAYMENT_PROVIDER=sandbox_test` in development/testing).
- Phase 12 entry gate QR code validation/check-in (`ticket_checkins`) remains cleanly deferred to Phase 12.
