# Phase 11 — Pre-Implementation Audit: Multi-Branch POS System, Counter Sales & Cashier Management

## 1. Existing System Audit Summary

### 1.1 Existing POS & Operational Schema (`packages/database/src/schema/operations.ts`)

- **`pos_terminals`**: `id`, `branchId`, `terminalCode` (`unique (branchId, terminalCode)`), `name`, `isActive`, `lastHeartbeatAt`, `createdAt`, `updatedAt`. Composite unique `(id, branchId)` enforces branch consistency.
- **`cashier_shifts`**: `id`, `branchId`, `terminalId`, `employeeId`, `status` (`OPEN | CLOSED | RECONCILED | DISCREPANCY`), `openingCashBalance`, `closingCashBalance`, `cashSalesTotal`, `cashRefundsTotal`, `currency`, `openedAt`, `closedAt`, `createdAt`, `updatedAt`. Enforces `cashier_shifts_terminal_branch_fk` (`(terminalId, branchId) -> pos_terminals.(id, branchId)`).
- **`cash_reconciliations`**: `id`, `shiftId` (`unique`), `branchId`, `reconciledBy`, `expectedCash`, `actualCash`, `difference`, `currency`, `status` (`BALANCED | OVER | SHORT | RESOLVED`), `notes`, `reconciledAt`. Enforces `cash_reconciliations_shift_branch_fk`.
- **`employee_activity_logs`**: `id`, `branchId`, `employeeUserId`, `terminalId`, `action`, `entityType`, `entityId`, `details`, `ipAddress`, `createdAt`.
- **Seed Data**: `posTerminals` table is already present and exported; branches 1 and 2 have active `branchSettings`, movies, screens, layouts, and showtimes.

### 1.2 Shared Booking, Inventory & Payment Engine

- **Centralized Inventory & Holds** (`apps/api/src/modules/inventory/`):
  - `PosInventoryController` (`GET /pos/showtimes/:showtimeId/seats`, `POST /pos/showtimes/:showtimeId/holds`, `GET /pos/holds/:holdId`, `DELETE /pos/holds/:holdId`) already enforces `RoleCode` and branch assignment checks via `SeatHoldService.assertEmployeeShowtimeBranchAccess` and uses the exact same `showtime_seats` and `seat_holds` tables (`channel: 'POS'`) as online checkout.
  - `SeatRealtimeGateway` (`/realtime/seats`) already broadcasts post-commit `seat.held`, `seat.released`, `seat.sold`, `seat.hold.expired`, and `seat.availability.updated` to all connected clients in `showtime:<showtimeId>`, enforcing branch verification for employee sockets.
- **Shared Booking & Pricing Engine** (`apps/api/src/modules/bookings/`):
  - `bookings` table already includes `channel` (`ONLINE | POS`) and `soldByEmployeeId`.
  - `BookingPricingService` computes exact minor-unit totals (`BigInt`) from `showtime_seats`, schedule-aware `ticket_pricing_rules`, `discounts` promos, and configured `branch_settings` service fee & tax rate.
  - `BookingStateMachineService` and `booking_status_history` audit every booking status transition.
- **Shared Payment Infrastructure** (`apps/api/src/modules/payments/`):
  - `payments` table includes `paymentMethod` (`CASH | CARD | BKASH | NAGAD | STRIPE | SSLCOMMERZ | OTHER`), `status`, `amount`, `currency`, `providerReference`, `idempotencyKey`, and `payment_transactions` records (`AUTHORIZATION | CAPTURE | CHARGE | VOID | REFUND`).
  - `PaymentService` & `PaymentProviderRegistryService` isolate external gateway verification cleanly.

### 1.3 Existing Authentication, RBAC & Branch Isolation

- **Employee Auth**: `POST /api/v1/auth/employee/login` issues access JWT + HttpOnly refresh cookie (`AuthPortal.Employee`).
- **Branch Isolation**: `BranchAccessService.verifyUserBranchAccess(userId, branchId)` queries PostgreSQL `branches.status = 'ACTIVE'`, `user_roles`, and `branch_employees.employee_status = 'ACTIVE'`. `BranchAccessGuard` (`@RequireBranchAccess`) verifies branch scoping and logs `UNAUTHORIZED_BRANCH_ACCESS_ATTEMPT` on violations.
- **Existing Roles & Permissions** (`packages/shared/src/enums/auth.enum.ts` & `packages/database/src/seed/development.ts`):
  - Operational roles: `SUPER_ADMIN`, `BRANCH_MANAGER`, `BRANCH_SUPERVISOR`, `CASHIER`, `TICKET_OPERATOR`.
  - Existing permissions include `ticket.sell`, `ticket.view`, `booking.create`, `booking.view`, `booking.cancel`, `booking.manage`, `payment.view`, `payment.refund`, `payment.manage`, `report.view`, `report.export`, `seating.view`, `seating.manage`.

---

## 2. Gaps Identified for Phase 11

1. **POS Granular Permissions & Role Grants**:
   - Add dedicated POS operational permissions (`pos.dashboard.view`, `pos.sales.create`, `pos.sales.view`, `pos.sales.cancel`, `pos.receipts.print`, `pos.receipts.reprint`, `pos.shifts.open`, `pos.shifts.close`, `pos.shifts.view`, `pos.shifts.reconcile`, `pos.shifts.approve`, `pos.terminals.view`, `pos.terminals.manage`, `pos.reports.view`, `pos.refunds.create`, `pos.refunds.approve`) cleanly to `PermissionCode`, `permissions` seed, and role grants (`BRANCH_MANAGER`, `BRANCH_SUPERVISOR`, `CASHIER`, `TICKET_OPERATOR`, `SUPER_ADMIN`).
2. **Database Extensions for POS Linkage & Reconciliation (`0009_phase11_pos_operations.sql`)**:
   - Extend `bookings`: optional `terminalId` (`pos_terminals`), `cashierShiftId` (`cashier_shifts`), `receiptNumber` (`varchar(40)` unique when set), `notes` (`text`), keeping `bookings` as the single centralized table (`channel = 'POS'`).
   - Extend `payments`: optional `cashierShiftId` (`cashier_shifts`), `terminalId` (`pos_terminals`), `amountTendered` (`numeric(12,2)`), `changeGiven` (`numeric(12,2)`), `collectedByEmployeeId` (`users.id`).
   - Extend `pos_terminals`: optional `deviceMetadata` (`jsonb`), `printerConfig` (`jsonb`: paper width `80mm | 58mm | A4`, header/footer), `allowConcurrentShifts` (`boolean` default `false`).
   - Extend `cashier_shifts`: `cardSalesTotal`, `mobileSalesTotal`, `otherSalesTotal`, `cashAdjustmentsTotal`, `transactionCount`, `openingNotes`, `closingNotes`, `approvedByUserId`, `approvedAt`, `approvalNotes`, plus partial unique indexes enforcing at most one open shift per cashier per branch and per terminal when concurrent shifts disallowed.
   - Add `pos_cash_adjustments` (paid-in / paid-out / safe-drop drawer adjustments tied to open shift + reason + actor) and `pos_receipt_prints` (immutable receipt print/reprint audit log with copy number).
3. **Backend Modules & Services (`apps/api/src/modules/pos/`)**:
   - Shared `PosAccessService` (verifies active employee status, branch assignment, terminal-to-branch membership, terminal `isActive`, and open shift when selling).
   - `PosTerminalsService` (list, create, update/toggle terminal within authorized branch).
   - `PosShiftsService` (open shift, get current open shift, list shifts, add drawer adjustment, close shift with authoritative server expected-cash math `(opening + cashSales - cashRefunds + cashAdjustments)`, variance calculation, manager approval/rejection enforcing separation of duties so cashier cannot approve own discrepancy!).
   - `PosSalesService` (reuses `BookingsService`/`BookingPricingService`, `SeatLockingService`/`SeatHoldService`, `PaymentService`, `BookingNotificationService`, `AuditService`, `SeatRealtimeService`! Converts `ACTIVE` POS hold into `bookings(channel='POS')` + `payments` inside one atomic transaction:
     - **CASH**: validates `amountTendered >= totalAmount` in minor units, calculates exact `changeGiven`, marks `payment = 'PAID'`, `booking = 'CONFIRMED'`, `showtime_seats` `HELD -> SOLD`, updates `cashier_shifts` totals + `transactionCount`, generates `receiptNumber`, records receipt print #1, emits Socket.IO `seat.sold` + branch POS event post-commit!
     - **CARD / BKASH / NAGAD / SSLCOMMERZ (External POS Payment)**: creates `PENDING`/`PROCESSING` booking + payment attempt, or verifies via `PaymentProviderRegistryService` / POS terminal reference cleanly without blindly marking unverified external gateways as paid!).
   - `PosReceiptsService` (authoritative receipt DTO built from immutable booking & payment snapshots + print/reprint audit logging).
   - `PosReportsService` & `PosDashboardService` (server-side aggregations strictly scoped to authorized branch: daily sales, by-movie, by-showtime, by-payment-method, by-cashier, by-terminal, shift reconciliations, CSV export).
4. **POS Socket.IO Branch Room Sync**:
   - Extend real-time events or add dedicated `/realtime/pos` gateway (authenticated employee + `verifyUserBranchAccess` room guard `branch:<branchId>`) broadcasting post-commit `pos.sale.completed`, `pos.shift.updated`, `pos.booking.updated`, while seat inventory continues broadcasting cleanly on `/realtime/seats` so Online & POS seat maps update simultaneously.
5. **Frontend Dedicated `/pos` App Shell & Pages**:
   - Update `getDefaultRouteForUser` / employee redirect so POS staff land smoothly on `/pos/dashboard` (while keeping `/employee` working cleanly for session checks!).
   - Build responsive counter-first dark UI across `/pos`, `/pos/dashboard`, `/pos/showtimes`, `/pos/sales/new` (reusing `SeatMap` + `SeatMapViewport` + `SeatLegend` from Phase 9!), `/pos/sales`, `/pos/sales/[saleId]`, `/pos/bookings`, `/pos/bookings/[bookingId]`, `/pos/shifts`, `/pos/shifts/open`, `/pos/shifts/[shiftId]`, `/pos/reconciliation`, `/pos/receipts`, `/pos/reports`, `/pos/terminal`, `/pos/settings`, `/pos/profile`.
   - Implement genuine print stylesheets (`@media print` supporting 80mm/58mm monochrome thermal + A4), offline/disconnect banner disabling inventory-sensitive sales cleanly without fake offline sales, and keyboard-fast workflows!
