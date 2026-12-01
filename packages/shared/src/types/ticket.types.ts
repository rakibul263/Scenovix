import type { HoldChannelValue } from './inventory.types';

export type TicketStatusValue =
  'ISSUED' | 'CHECKED_IN' | 'CANCELLED' | 'REFUNDED' | 'EXPIRED' | 'VOIDED';

export type TicketVerificationMethodValue = 'QR' | 'MANUAL';

export type TicketScanResultCode =
  | 'VALID'
  | 'ALREADY_CHECKED_IN'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'EXPIRED'
  | 'VOIDED'
  | 'INVALID'
  | 'WRONG_BRANCH'
  | 'NOT_YET_VALID'
  | 'SHOWTIME_CLOSED';

export interface CustomerTicketSummaryDto {
  id: string;
  ticketNumber: string;
  bookingId: string;
  bookingReference: string;
  channel: HoldChannelValue;
  status: TicketStatusValue;
  movieTitle: string;
  posterUrl: string | null;
  branchId: string;
  branchName: string;
  branchTimezone: string;
  cinemaName: string;
  screenName: string;
  showtimeId: string;
  showtimeStart: string;
  showtimeEnd: string;
  seatLabel: string;
  seatCategory: string;
  issuedAt: string;
  checkedInAt: string | null;
}

export interface CustomerTicketDetailDto extends CustomerTicketSummaryDto {
  guestName: string | null;
  qrPayload: string | null;
  entryInstructions: string | null;
  entryWindowOpenAt: string;
  entryWindowCloseAt: string;
  revocationReason: string | null;
  cancelledAt: string | null;
  refundedAt: string | null;
  expiredAt: string | null;
  voidedAt: string | null;
}

export interface PosTicketVerificationResultDto {
  valid: boolean;
  resultCode: TicketScanResultCode;
  message: string;
  verificationMethod: TicketVerificationMethodValue;
  ticketId: string | null;
  ticketNumber: string | null;
  bookingReference: string | null;
  ticketStatus: TicketStatusValue | null;
  movieTitle: string | null;
  branchId: string | null;
  branchName: string | null;
  cinemaName: string | null;
  screenName: string | null;
  showtimeStart: string | null;
  branchTimezone: string | null;
  seatLabel: string | null;
  seatCategory: string | null;
  checkedInAt: string | null;
  entryWindowOpenAt: string | null;
  entryWindowCloseAt: string | null;
  scannedAt: string;
  scannedByName: string | null;
  terminalCode: string | null;
}

export interface PosTicketLookupItemDto {
  id: string;
  ticketNumber: string;
  bookingId: string;
  bookingReference: string;
  channel: HoldChannelValue;
  status: TicketStatusValue;
  movieTitle: string;
  cinemaName: string;
  screenName: string;
  showtimeId: string;
  showtimeStart: string;
  showtimeEnd: string;
  branchTimezone: string;
  seatLabel: string;
  seatCategory: string;
  issuedAt: string;
  checkedInAt: string | null;
}

export interface PosTicketScanLogDto {
  id: string;
  ticketId: string | null;
  ticketNumber: string | null;
  bookingReference: string | null;
  branchId: string;
  showtimeId: string | null;
  movieTitle: string | null;
  seatLabel: string | null;
  verificationMethod: TicketVerificationMethodValue;
  resultCode: TicketScanResultCode;
  failureReason: string | null;
  scannedByUserId: string;
  scannedByName: string | null;
  terminalCode: string | null;
  correlationId: string | null;
  scannedAt: string;
}

export interface BranchEntryPolicyDto {
  branchId: string;
  entryOpenMinutesBefore: number;
  entryCloseMinutesAfterStart: number | null;
  entryInstructions: string | null;
}
