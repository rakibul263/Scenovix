# Scenovix Phase 14 — Analytics, Reporting & Business Intelligence

## 1. Architectural Guarantees

- **Authoritative Persisted Calculations Only**: Every metric in `AnalyticsService` queries PostgreSQL directly (`bookings`, `booking_seats`, `payments`, `refunds`, `cashier_shifts`, `cash_reconciliations`, `showtimes`, `showtime_seats`, `tickets`, `ticket_checkins`, `ticket_scan_logs`) using `NUMERIC(12, 2)` mapped into `BigInt` minor units (`@scenovix/shared`).
- **Multi-Currency Accuracy**: Company-wide Super Admin endpoints never blindly add distinct currencies together. Financial metrics are aggregated per currency (`totalsByCurrency`) alongside per-branch local currency breakdowns (`byBranch`).
- **Historical Layout Integrity**: Showtime occupancy calculates sellable capacity directly from initialized `showtime_seats` bound to each showtime's pinned `layout_version_id`, preventing later edits to screen drafts/layouts from corrupting historical utilization metrics.
- **Timezone Boundary Correctness**: Report windows convert calendar `fromDate`..`toDate` to exact `[startUtc, endExclusiveUtc)` bounds in the branch's configured IANA timezone via `branchLocalToUtcDate`.

## 2. Granular Permissions & Portal Isolation

New permissions seeded cleanly in `packages/database/src/seed/development.ts`:

- `analytics.view.global`, `reports.export.global` (Super Admin company-wide endpoints `/api/v1/admin/analytics/*`, `/api/v1/admin/reports/export`)
- `analytics.view.branch`, `analytics.view.revenue`, `analytics.view.payments`, `analytics.view.refunds`, `analytics.view.cashiers`, `analytics.view.checkins`, `reports.export.branch` (Branch Manager & authorized Supervisor endpoints `/api/v1/pos/analytics/*`, `/api/v1/pos/analytics/export`, strictly locked to `PosAccessService.resolveEmployeeBranchContext`)
- Customers, Cashiers, and Ticket Operators are blocked (`403 Forbidden`) from financial/BI analytics endpoints.

## 3. Exports & Database Indexes

- **Exports (`AnalyticsExportService`)**:
  - **CSV**: RFC 4180 CSV with formula-injection protection (`sanitizeCsvCell` prefixes leading `=`, `+`, `-`, `@`, `\t`, `\r`).
  - **XLSX**: Genuine Excel workbooks built with `exceljs`.
  - **PDF**: Executive tabular PDF documents built with `pdfkit`.
  - Every export generates an immutable `ANALYTICS_REPORT_EXPORTED` audit log record.
- **Migration `0012_phase14_analytics_indexes.sql`**: Adds composite indexes on `(branch_id, created_at)`, `(status, created_at)` on `bookings`, `payments`, `refunds`, and `(branch_id, opened_at)` on `cashier_shifts`.
