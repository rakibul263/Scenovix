import type {
  BookingDetailDto,
  BookingPriceBreakdownDto,
  BookingStatusValue,
  PaymentMethodValue,
  PaymentStatusValue,
} from './booking.types';

export type CashierShiftStatusValue = 'OPEN' | 'CLOSED' | 'RECONCILED' | 'DISCREPANCY';
export type PosCashAdjustmentTypeValue = 'PAID_IN' | 'PAID_OUT' | 'SAFE_DROP';
export type ReconciliationStatusValue = 'BALANCED' | 'OVER' | 'SHORT' | 'RESOLVED';
export type ShiftApprovalStatusValue =
  'NOT_REQUIRED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
export type ReceiptPaperWidth = '80mm' | '58mm' | 'A4';

export enum PosErrorCode {
  ShiftRequired = 'POS_SHIFT_REQUIRED',
  ShiftAlreadyOpen = 'POS_SHIFT_ALREADY_OPEN',
  ShiftNotFound = 'POS_SHIFT_NOT_FOUND',
  ShiftClosed = 'POS_SHIFT_CLOSED',
  ShiftSelfApprovalForbidden = 'POS_SHIFT_SELF_APPROVAL_FORBIDDEN',
  TerminalNotFound = 'POS_TERMINAL_NOT_FOUND',
  TerminalInactive = 'POS_TERMINAL_INACTIVE',
  TerminalOccupied = 'POS_TERMINAL_OCCUPIED',
  TerminalBranchMismatch = 'POS_TERMINAL_BRANCH_MISMATCH',
  InsufficientCashTendered = 'POS_INSUFFICIENT_CASH_TENDERED',
  ReconciliationAlreadyExists = 'POS_RECONCILIATION_ALREADY_EXISTS',
  BranchAccessDenied = 'POS_BRANCH_ACCESS_DENIED',
}

export interface PosTerminalDto {
  id: string;
  branchId: string;
  terminalCode: string;
  name: string;
  isActive: boolean;
  allowConcurrentShifts: boolean;
  printerConfig: {
    paperWidth?: ReceiptPaperWidth;
    footerNote?: string;
  } | null;
  deviceMetadata: Record<string, unknown> | null;
  lastHeartbeatAt: string | null;
  activeShift: {
    shiftId: string;
    employeeId: string;
    employeeName: string | null;
    openedAt: string;
  } | null;
}

export interface PosCashAdjustmentDto {
  id: string;
  shiftId: string;
  adjustmentType: PosCashAdjustmentTypeValue;
  signedAmount: string;
  currency: string;
  reason: string;
  createdByUserId: string;
  createdByName: string | null;
  createdAt: string;
}

export interface CashReconciliationDto {
  id: string;
  shiftId: string;
  branchId: string;
  reconciledBy: string;
  reconciledByName: string | null;
  expectedCash: string;
  actualCash: string;
  difference: string;
  currency: string;
  status: ReconciliationStatusValue;
  notes: string | null;
  reconciledAt: string;
}

export interface CashierShiftDto {
  id: string;
  branchId: string;
  branchName: string | null;
  terminalId: string;
  terminalCode: string | null;
  terminalName: string | null;
  employeeId: string;
  employeeName: string | null;
  employeeEmail: string | null;
  status: CashierShiftStatusValue;
  openingCashBalance: string;
  closingCashBalance: string | null;
  cashSalesTotal: string;
  cardSalesTotal: string;
  mobileSalesTotal: string;
  otherSalesTotal: string;
  cashRefundsTotal: string;
  cashAdjustmentsTotal: string;
  expectedCashInDrawer: string;
  transactionCount: number;
  currency: string;
  openingNotes: string | null;
  closingNotes: string | null;
  approvalStatus: ShiftApprovalStatusValue;
  approvedByUserId: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  approvalNotes: string | null;
  openedAt: string;
  closedAt: string | null;
  reconciliation: CashReconciliationDto | null;
}

export interface PosShiftDetailDto extends CashierShiftDto {
  adjustments: PosCashAdjustmentDto[];
}

export interface PosShowtimeSummaryDto {
  id: string;
  branchId: string;
  branchName: string;
  branchCurrency: string;
  branchTimezone: string;
  cinemaId: string;
  cinemaName: string;
  screenId: string;
  screenName: string;
  screenType: string;
  movieId: string;
  movieTitle: string;
  posterUrl: string | null;
  durationMinutes: number;
  ageRating: string | null;
  startTime: string;
  endTime: string;
  basePrice: string;
  pricingCurrency: string;
  language: string;
  availableSeatCount: number;
  heldSeatCount: number;
  soldSeatCount: number;
  totalSeatCount: number;
  status: string;
}

export interface PosSaleQuoteResponseDto {
  showtimeId: string;
  branchId: string;
  branchCurrency: string;
  holdGroupId: string;
  holdExpiresAt: string;
  breakdown: BookingPriceBreakdownDto;
}

export interface PosSaleSummaryDto {
  bookingId: string;
  bookingReference: string;
  receiptNumber: string | null;
  status: BookingStatusValue;
  paymentStatus: PaymentStatusValue;
  paymentMethod: PaymentMethodValue | null;
  amountPaid: string;
  amountTendered: string | null;
  changeGiven: string | null;
  currency: string;
  seatCount: number;
  seatLabels: string[];
  movieTitle: string | null;
  cinemaName: string | null;
  screenName: string | null;
  showtimeStart: string | null;
  customerName: string | null;
  customerPhone: string | null;
  cashierName: string | null;
  terminalCode: string | null;
  cashierShiftId: string | null;
  createdAt: string;
  confirmedAt: string | null;
}

export interface PosCreateSaleResponseDto {
  sale: BookingDetailDto;
  receiptNumber: string | null;
  amountTendered: string | null;
  changeGiven: string | null;
  paymentActionRequired: boolean;
  gatewayUrl: string | null;
  gatewaySessionKey: string | null;
  activeShift: CashierShiftDto | null;
}

export interface PosReceiptPrintLogDto {
  id: string;
  copyNumber: number;
  isReprint: boolean;
  paperWidth: ReceiptPaperWidth;
  reason: string | null;
  printedByUserId: string;
  printedByName: string | null;
  terminalCode: string | null;
  printedAt: string;
}

export interface PosReceiptDto {
  bookingId: string;
  bookingReference: string;
  receiptNumber: string;
  branchId: string;
  branchName: string;
  branchAddress: string | null;
  branchPhone: string | null;
  cinemaName: string;
  screenName: string;
  movieTitle: string;
  showtimeStart: string | null;
  branchTimezone: string;
  terminalCode: string | null;
  terminalName: string | null;
  cashierName: string | null;
  cashierShiftId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  seats: Array<{
    seatLabel: string;
    rowLabel: string;
    sectionName: string;
    categoryName: string;
    unitPrice: string;
    finalPrice: string;
  }>;
  subtotal: string;
  discountAmount: string;
  serviceFeeAmount: string;
  taxAmount: string;
  totalAmount: string;
  currency: string;
  paymentMethod: PaymentMethodValue | null;
  paymentStatus: PaymentStatusValue;
  amountTendered: string | null;
  changeGiven: string | null;
  bookingStatus: BookingStatusValue;
  issuedAt: string;
  footerNote: string | null;
  defaultPaperWidth: ReceiptPaperWidth;
  printCount: number;
  printHistory: PosReceiptPrintLogDto[];
}

export interface PosDashboardSummaryDto {
  branchId: string;
  branchName: string;
  branchCode: string;
  branchCurrency: string;
  branchTimezone: string;
  dateLabel: string;
  todayGrossSales: string;
  todayCashSales: string;
  todayCardSales: string;
  todayMobileSales: string;
  todayOtherSales: string;
  todayRefundsTotal: string;
  todayNetSales: string;
  todayTransactions: number;
  todayTicketsSold: number;
  activeShift: CashierShiftDto | null;
  openShiftsCount: number;
  upcomingShowtimes: PosShowtimeSummaryDto[];
  recentSales: PosSaleSummaryDto[];
}

export interface PosBranchReportsDto {
  branchId: string;
  branchName: string;
  branchCurrency: string;
  fromDate: string;
  toDate: string;
  summary: {
    totalGrossSales: string;
    totalDiscountAmount: string;
    totalRefundsAmount: string;
    totalNetSales: string;
    totalTransactions: number;
    totalTicketsSold: number;
  };
  byPaymentMethod: Array<{
    paymentMethod: string;
    transactions: number;
    grossAmount: string;
  }>;
  byMovie: Array<{
    movieId: string | null;
    movieTitle: string;
    ticketsSold: number;
    transactions: number;
    grossAmount: string;
  }>;
  byShowtime: Array<{
    showtimeId: string;
    movieTitle: string;
    screenName: string;
    startTime: string;
    ticketsSold: number;
    grossAmount: string;
  }>;
  byCashier: Array<{
    employeeId: string | null;
    employeeName: string;
    shiftsCount: number;
    transactions: number;
    grossAmount: string;
  }>;
  byTerminal: Array<{
    terminalId: string | null;
    terminalCode: string;
    terminalName: string;
    transactions: number;
    grossAmount: string;
  }>;
  reconciliations: Array<{
    shiftId: string;
    terminalCode: string | null;
    cashierName: string | null;
    openedAt: string;
    closedAt: string | null;
    expectedCash: string;
    actualCash: string;
    difference: string;
    status: ReconciliationStatusValue;
    approvalStatus: ShiftApprovalStatusValue;
  }>;
}
