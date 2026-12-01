# Scenovix Phase 14 — Pre-Implementation Analytics & Reporting Audit

## 1. Existing Reporting & Accounting Infrastructure

- **Authoritative Transactional Tables**:
  - `bookings` (`id`, `branch_id`, `showtime_id`, `channel`, `status`, `payment_status_snapshot`, `subtotal`, `discount_amount`, `service_fee_amount`, `tax_amount`, `total_amount`, `currency`, `confirmed_at`, `created_at`)
  - `booking_seats` (`booking_id`, `showtime_id`, `seat_id`, `category_name_snapshot`, `ticket_price`, `currency`)
  - `payments` (`id`, `booking_id`, `cashier_shift_id`, `terminal_id`, `collected_by_employee_id`, `provider`, `payment_method`, `status`, `amount`, `paid_at`, `verified_at`, `created_at`)
  - `payment_transactions` (`payment_id`, `transaction_type`, `status`, `amount`, `currency`, `created_at`)
  - `refunds` (`id`, `payment_id`, `booking_id`, `processed_by_user_id`, `amount`, `currency`, `status`, `reason`, `processed_at`, `created_at`)
  - `cashier_shifts` (`id`, `branch_id`, `terminal_id`, `employee_id`, `status`, `opening_cash_balance`, `closing_cash_balance`, `cash_sales_total`, `card_sales_total`, `mobile_sales_total`, `other_sales_total`, `cash_refunds_total`, `cash_adjustments_total`, `transaction_count`, `approval_status`, `opened_at`, `closed_at`)
  - `cash_reconciliations` (`shift_id`, `branch_id`, `reconciled_by`, `expected_cash`, `actual_cash`, `difference`, `status`, `reconciled_at`)
  - `showtimes`, `showtime_seats`, `screen_layout_versions`, `tickets`, `ticket_checkins`, `ticket_scan_logs`
- **Existing Branch POS Reports**: `PosReportsService` (`apps/api/src/modules/pos/pos-reports.service.ts`) already computes daily/range branch summaries and CSV export (`sanitizeCsvCell` against spreadsheet formula injection).
- **Identified Gaps Addressed in Phase 14**:
  1. Company-wide Super Admin analytics across branches with currency-safe grouping (`byCurrency` and per-branch currency reporting so multi-currency totals are never misleadingly summed together).
  2. Exact branch-timezone boundary translation (`branchLocalToUtcDate`) instead of naive `T00:00:00.000Z` bounds.
  3. Dedicated BI analytics modules covering Booking Funnel, Showtime Occupancy (against pinned historical `layout_version_id` capacity), Refund Breakdown (succeeded vs pending/failed, partial vs full), Payment Gateway Success/Failure telemetry, Ticket Check-In Attendance Rates, Cashier Variance Tracking, and multi-format exports (CSV, native XLSX via `exceljs`, and PDF via `pdfkit`).
  4. Granular analytics & export permissions (`analytics.view.*`, `reports.export.*`) with strict branch isolation.
