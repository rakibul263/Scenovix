# Scenovix Phase 14 — Authoritative Metric Definitions & Calculation Rules

All monetary values use `NUMERIC(12, 2)` / `BigInt` minor units (`parseDecimalToMinorUnits`, `formatMinorUnitsToDecimal`). Never mix currencies into an unweighted scalar sum; multi-currency company-wide reports expose explicit per-currency totals (`totalsByCurrency`) alongside per-branch local currency breakdowns.

## 1. Financial & Revenue Metrics

- **Settled Revenue Bookings (`SettledBookings`)**: Rows in `bookings` where `status IN ('CONFIRMED', 'PARTIALLY_REFUNDED', 'REFUNDED')`. `PENDING`, `EXPIRED`, `FAILED`, and unconfirmed `CANCELLED` bookings never count toward gross revenue.
- **Gross Ticket Revenue (`grossRevenue`)**: Sum of `bookings.total_amount` (inclusive of subtotal + fees + tax minus discounts) across `SettledBookings`.
- **Gross Base / Subtotal (`subtotalRevenue`)**: Sum of `bookings.subtotal`.
- **Total Discounts (`discountTotal`)**: Sum of `bookings.discount_amount`.
- **Service Fees & Taxes (`serviceFeeTotal`, `taxTotal`)**: Sum of `bookings.service_fee_amount` and `bookings.tax_amount`.
- **Settled Refunds (`settledRefundsAmount`)**: Sum of `refunds.amount` where `refunds.status = 'SUCCEEDED'`. (`PENDING` / `FAILED` refunds are reported separately as `pendingRefundsAmount` / `failedRefundCount`.)
- **Net Revenue (`netRevenue`)**: `grossRevenue - settledRefundsAmount` calculated in integer minor units per currency.
- **Average Order Value (`averageOrderValue`)**: `grossRevenue / settledBookingCount` (returns `'0.00'` when denominator is `0`).
- **Period-over-Period Delta**: Comparing `[fromDate..toDate]` against the equal-length immediately preceding calendar range (`previousFromDate..previousToDate`), with percentage growth clamped safely to `null` when previous period denominator is `0`.

## 2. Ticket, Channel & Capacity / Occupancy Metrics

- **Tickets Sold (`ticketsSold`)**: Count of `booking_seats` rows belonging to `SettledBookings` (or net non-refunded seats reported separately as `activeTicketsCount` vs `refundedTicketsCount`).
- **Online vs POS Share (`onlineRevenue`, `posRevenue`, `onlineSharePct`, `posSharePct`)**: Partitioned by `bookings.channel IN ('ONLINE', 'POS')`.
- **Showtime Total Sellable Capacity (`sellableCapacity`)**: Total initialized sellable `showtime_seats` for the showtime (`status != 'UNAVAILABLE'`), bound historically to `showtimes.layout_version_id`.
- **OperationalBlockedSeats (`blockedSeats`)**: Count of `showtime_seats` where `status = 'BLOCKED'`.
- **Occupied / Sold Seats (`soldSeats`)**: Count of `showtime_seats` where `status IN ('SOLD', 'BOOKED')`.
- **Occupancy Rate (`occupancyRatePct`)**: `(soldSeats / sellableCapacity) * 100` formatted to 2 decimal places (`'0.00'` when `sellableCapacity = 0`).

## 3. Booking Funnel & Payment Telemetry

- **Initiated Bookings**: All `bookings` created within the period window.
- **Confirmed Bookings**: Bookings reaching `status IN ('CONFIRMED', 'PARTIALLY_REFUNDED', 'REFUNDED')`.
- **Conversion Rate (`conversionRatePct`)**: `(confirmedBookings / initiatedBookings) * 100`.
- **Payment Success Rate (`paymentSuccessRatePct`)**: Count of `payments` with `status IN ('PAID', 'PARTIALLY_REFUNDED', 'REFUNDED')` divided by total terminal + settled payment attempts (`status != 'PENDING'`), `'0.00'` when `0`.

## 4. Cashier Shifts, Reconciliation & Entry Check-In

- **Shift Variance (`varianceAmount`)**: `cash_reconciliations.difference = actual_cash - expected_cash`.
  - Exact `0.00` = `'BALANCED'`
  - Negative (`< 0`) = `'SHORT'`
  - Positive (`> 0`) = `'OVER'`
- **Check-In Rate (`checkInRatePct`)**: Count of issued/redeemed tickets with `tickets.status = 'CHECKED_IN'` (backed by `ticket_checkins`) divided by eligible issued/redeemed tickets (`status IN ('ISSUED', 'CHECKED_IN')`), `'0.00'` when `0`.

## 5. Timezone Boundary Rules

- Branch reports convert `fromDate` `00:00:00` through `toDate` `23:59:59.999` in `branches.timezone` (e.g., `Asia/Dhaka`, `America/New_York`) via `branchLocalToUtcDate`.
- Company-wide cross-branch reports convert using an explicit business timezone parameter (defaulting to `UTC` or selected branch timezone), ensuring consistent boundary alignment without silent local-server timezone drift.
