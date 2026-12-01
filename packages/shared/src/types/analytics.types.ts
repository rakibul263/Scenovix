export type AnalyticsDatePreset = 'today' | '7d' | '30d' | 'this_month' | 'custom';

export type AnalyticsGranularity = 'day' | 'week' | 'month';

export type AnalyticsExportFormat = 'csv' | 'xlsx' | 'pdf';

export type AnalyticsReportDataset =
  | 'overview'
  | 'revenue'
  | 'branches'
  | 'movies'
  | 'showtimes'
  | 'bookings'
  | 'payments'
  | 'refunds'
  | 'cashiers'
  | 'checkins';

export interface AnalyticsFilterQueryDto {
  preset?: AnalyticsDatePreset;
  fromDate?: string;
  toDate?: string;
  branchId?: string;
  movieId?: string;
  cinemaId?: string;
  channel?: 'ALL' | 'ONLINE' | 'POS';
  currency?: string;
  timezone?: string;
  granularity?: AnalyticsGranularity;
}

export interface CurrencyRevenueTotalsDto {
  currency: string;
  grossRevenue: string;
  subtotalRevenue: string;
  discountTotal: string;
  serviceFeeTotal: string;
  taxTotal: string;
  settledRefundsAmount: string;
  pendingRefundsAmount: string;
  netRevenue: string;
  onlineRevenue: string;
  posRevenue: string;
  averageOrderValue: string;
  settledBookings: number;
  ticketsSold: number;
  previousNetRevenue: string;
  netRevenueGrowthPct: string | null;
}

export interface AnalyticsOverviewDto {
  scope: 'GLOBAL' | 'BRANCH';
  fromDate: string;
  toDate: string;
  previousFromDate: string;
  previousToDate: string;
  timezone: string;
  branchId: string | null;
  branchName: string | null;
  totalsByCurrency: CurrencyRevenueTotalsDto[];
  kpis: {
    totalSettledBookings: number;
    totalTicketsSold: number;
    onlineTicketsSold: number;
    posTicketsSold: number;
    onlineSharePct: string;
    posSharePct: string;
    averageOccupancyRatePct: string;
    checkInRatePct: string;
    paymentSuccessRatePct: string;
    refundCount: number;
    activeShiftCount: number;
    cashVarianceCount: number;
    cashVarianceTotalByCurrency: Array<{ currency: string; netVariance: string }>;
    previousPeriod: {
      totalSettledBookings: number;
      totalTicketsSold: number;
      bookingGrowthPct: string | null;
      ticketsGrowthPct: string | null;
    };
  };
}

export interface RevenueTrendPointDto {
  bucketDate: string;
  currency: string;
  grossRevenue: string;
  refundsAmount: string;
  netRevenue: string;
  onlineRevenue: string;
  posRevenue: string;
  bookingsCount: number;
  ticketsSold: number;
}

export interface ChannelBreakdownItemDto {
  channel: 'ONLINE' | 'POS';
  currency: string;
  settledBookings: number;
  ticketsSold: number;
  grossRevenue: string;
  sharePct: string;
}

export interface PaymentMethodAnalyticsItemDto {
  paymentMethod: string;
  provider: string;
  currency: string;
  attemptCount: number;
  succeededCount: number;
  failedCount: number;
  pendingCount: number;
  successRatePct: string;
  grossPaidAmount: string;
}

export interface BranchComparisonItemDto {
  branchId: string;
  branchCode: string;
  branchName: string;
  city: string;
  currency: string;
  timezone: string;
  grossRevenue: string;
  refundsAmount: string;
  netRevenue: string;
  onlineRevenue: string;
  posRevenue: string;
  settledBookings: number;
  ticketsSold: number;
  occupancyRatePct: string;
  checkInRatePct: string;
  refundRatePct: string;
}

export interface RevenueAnalyticsDto {
  overview: AnalyticsOverviewDto;
  trend: RevenueTrendPointDto[];
  byChannel: ChannelBreakdownItemDto[];
  byPaymentMethod: PaymentMethodAnalyticsItemDto[];
  byBranch: BranchComparisonItemDto[];
}

export interface MoviePerformanceItemDto {
  movieId: string | null;
  title: string;
  slug: string | null;
  releaseDate: string | null;
  currency: string;
  showtimesCount: number;
  ticketsSold: number;
  settledBookings: number;
  grossRevenue: string;
  refundsAmount: string;
  netRevenue: string;
  occupancyRatePct: string;
  checkInRatePct: string;
}

export interface ShowtimeOccupancyItemDto {
  showtimeId: string;
  branchId: string;
  branchName: string;
  cinemaName: string;
  screenName: string;
  movieId: string;
  movieTitle: string;
  startTime: string;
  localDate: string;
  localStartTime: string;
  status: string;
  currency: string;
  layoutVersionNumber: number;
  sellableCapacity: number;
  soldSeats: number;
  heldSeats: number;
  blockedSeats: number;
  availableSeats: number;
  occupancyRatePct: string;
  grossRevenue: string;
}

export interface BookingFunnelAnalyticsDto {
  fromDate: string;
  toDate: string;
  timezone: string;
  initiatedCount: number;
  confirmedCount: number;
  pendingCount: number;
  expiredCount: number;
  cancelledCount: number;
  failedCount: number;
  refundedCount: number;
  partiallyRefundedCount: number;
  conversionRatePct: string;
  cancellationRatePct: string;
  expirationRatePct: string;
  consumedHoldsCount: number;
  expiredHoldsCount: number;
  byChannel: Array<{
    channel: 'ONLINE' | 'POS';
    initiatedCount: number;
    confirmedCount: number;
    conversionRatePct: string;
  }>;
}

export interface RefundAnalyticsDto {
  fromDate: string;
  toDate: string;
  timezone: string;
  byCurrency: Array<{
    currency: string;
    succeededCount: number;
    succeededAmount: string;
    pendingCount: number;
    pendingAmount: string;
    failedCount: number;
    partialRefundBookingsCount: number;
    fullRefundBookingsCount: number;
    refundRatePct: string;
  }>;
  reasonsSummary: Array<{
    reason: string;
    count: number;
    amount: string;
    currency: string;
  }>;
  recentRefunds: Array<{
    refundId: string;
    bookingReference: string;
    branchId: string;
    branchName: string;
    amount: string;
    currency: string;
    status: string;
    reason: string;
    processedAt: string | null;
    createdAt: string;
  }>;
}

export interface CashierPerformanceItemDto {
  employeeId: string;
  employeeName: string;
  branchId: string;
  branchName: string;
  currency: string;
  shiftsCount: number;
  closedShiftsCount: number;
  transactionsCount: number;
  cashSalesTotal: string;
  cardSalesTotal: string;
  mobileSalesTotal: string;
  otherSalesTotal: string;
  grossSalesTotal: string;
  cashRefundsTotal: string;
  expectedCashTotal: string;
  actualCashTotal: string;
  varianceTotal: string;
  balancedShiftsCount: number;
  overShiftsCount: number;
  shortShiftsCount: number;
  pendingApprovalsCount: number;
}

export interface CheckInAnalyticsDto {
  fromDate: string;
  toDate: string;
  timezone: string;
  issuedEligibleCount: number;
  checkedInCount: number;
  revokedCount: number;
  expiredCount: number;
  checkInRatePct: string;
  scanAttemptsTotal: number;
  validScanCount: number;
  rejectedScanCount: number;
  byVerificationMethod: Array<{
    method: string;
    count: number;
  }>;
  byRejectionResult: Array<{
    resultCode: string;
    count: number;
  }>;
  byBranch: Array<{
    branchId: string;
    branchName: string;
    eligibleCount: number;
    checkedInCount: number;
    checkInRatePct: string;
    scanAttemptsTotal: number;
    rejectedScanCount: number;
  }>;
}
