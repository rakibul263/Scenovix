import type {
  ApproveCashierShiftInput,
  BookingDetailDto,
  BookingRefundDto,
  CashierShiftDto,
  CloseCashierShiftInput,
  CreateCashAdjustmentInput,
  CreatePosSaleInput,
  CreatePosTerminalInput,
  OpenCashierShiftInput,
  PaginatedResponse,
  PaymentVerificationResultDto,
  PosBranchReportsDto,
  PosCreateSaleResponseDto,
  PosDashboardSummaryDto,
  PosReceiptDto,
  PosSaleQuoteResponseDto,
  PosSaleSummaryDto,
  PosShiftDetailDto,
  PosShowtimeSummaryDto,
  PosTerminalDto,
  QuotePosSaleInput,
  RecordReceiptPrintInput,
  SeatHoldGroupDto,
  ShowtimeSeatMapResponseDto,
  UpdatePosTerminalInput,
} from '@scenovix/shared';

import { apiRequest } from '../api-client';
import { publicEnv } from '../env';

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export async function getPosDashboard(accessToken: string | null, branchId?: string) {
  return apiRequest<PosDashboardSummaryDto>(`/pos/dashboard${buildQuery({ branchId })}`, {
    accessToken,
  });
}

export async function listPosShowtimes(
  accessToken: string | null,
  params?: { branchId?: string; movieId?: string; date?: string; search?: string },
) {
  return apiRequest<{
    branchId: string;
    branchName: string;
    branchCurrency: string;
    branchTimezone: string;
    showtimes: PosShowtimeSummaryDto[];
  }>(`/pos/showtimes${buildQuery(params ?? {})}`, {
    accessToken,
  });
}

export async function getPosShowtimeSeatMap(accessToken: string | null, showtimeId: string) {
  return apiRequest<ShowtimeSeatMapResponseDto>(`/pos/showtimes/${showtimeId}/seats`, {
    accessToken,
  });
}

export async function createPosHold(params: {
  showtimeId: string;
  seatIds: string[];
  idempotencyKey: string;
  accessToken: string | null;
}) {
  return apiRequest<SeatHoldGroupDto>(`/pos/showtimes/${params.showtimeId}/holds`, {
    method: 'POST',
    accessToken: params.accessToken,
    headers: { 'Idempotency-Key': params.idempotencyKey },
    body: { seatIds: params.seatIds, idempotencyKey: params.idempotencyKey },
  });
}

export async function releasePosHold(params: {
  holdId: string;
  idempotencyKey: string;
  accessToken: string | null;
}) {
  return apiRequest<SeatHoldGroupDto>(`/pos/holds/${params.holdId}`, {
    method: 'DELETE',
    accessToken: params.accessToken,
    headers: { 'Idempotency-Key': params.idempotencyKey },
  });
}

export async function quotePosSale(accessToken: string | null, input: QuotePosSaleInput) {
  return apiRequest<PosSaleQuoteResponseDto>('/pos/sales/quote', {
    method: 'POST',
    accessToken,
    body: input,
  });
}

export async function createPosSale(
  accessToken: string | null,
  input: CreatePosSaleInput,
  idempotencyKey: string,
) {
  return apiRequest<PosCreateSaleResponseDto>('/pos/sales', {
    method: 'POST',
    accessToken,
    headers: { 'Idempotency-Key': idempotencyKey },
    body: { ...input, idempotencyKey },
  });
}

export async function verifyPosSalePayment(
  accessToken: string | null,
  bookingId: string,
  body: {
    paymentId?: string;
    provider?: string;
    providerReference?: string;
    valId?: string;
    simulatedOutcome?: 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'PENDING';
  },
) {
  return apiRequest<{ verification: PaymentVerificationResultDto; sale: BookingDetailDto }>(
    `/pos/sales/${bookingId}/verify-payment`,
    {
      method: 'POST',
      accessToken,
      body,
    },
  );
}

export async function listPosSales(
  accessToken: string | null,
  params?: {
    branchId?: string;
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    paymentMethod?: string;
    channel?: string;
    fromDate?: string;
    toDate?: string;
  },
) {
  return apiRequest<PaginatedResponse<PosSaleSummaryDto>>(
    `/pos/sales${buildQuery((params ?? {}) as Record<string, string | number | undefined>)}`,
    { accessToken },
  );
}

export async function getPosSaleDetail(accessToken: string | null, bookingId: string) {
  return apiRequest<BookingDetailDto>(`/pos/sales/${bookingId}`, { accessToken });
}

export async function cancelPendingPosSale(
  accessToken: string | null,
  bookingId: string,
  reason?: string,
) {
  return apiRequest<BookingDetailDto>(`/pos/sales/${bookingId}/cancel`, {
    method: 'POST',
    accessToken,
    body: { ...(reason ? { reason } : {}) },
  });
}

export async function refundPosSale(
  accessToken: string | null,
  bookingId: string,
  body: { reason: string; amount?: string },
  idempotencyKey: string,
) {
  return apiRequest<BookingRefundDto>(`/pos/sales/${bookingId}/refund`, {
    method: 'POST',
    accessToken,
    headers: { 'Idempotency-Key': idempotencyKey },
    body: { ...body, idempotencyKey },
  });
}

export async function listPosTerminals(accessToken: string | null, branchId?: string) {
  return apiRequest<{ branchId: string; terminals: PosTerminalDto[] }>(
    `/pos/terminals${buildQuery({ branchId })}`,
    { accessToken },
  );
}

export async function createPosTerminal(
  accessToken: string | null,
  input: CreatePosTerminalInput & { branchId?: string },
) {
  return apiRequest<PosTerminalDto>('/pos/terminals', {
    method: 'POST',
    accessToken,
    body: input,
  });
}

export async function updatePosTerminal(
  accessToken: string | null,
  terminalId: string,
  input: UpdatePosTerminalInput,
) {
  return apiRequest<PosTerminalDto>(`/pos/terminals/${terminalId}`, {
    method: 'PATCH',
    accessToken,
    body: input,
  });
}

export async function touchPosTerminalHeartbeat(accessToken: string | null, terminalId: string) {
  return apiRequest<{ ok: boolean }>(`/pos/terminals/${terminalId}/heartbeat`, {
    method: 'POST',
    accessToken,
  });
}

export async function getActivePosShift(accessToken: string | null, branchId?: string) {
  return apiRequest<{ branchId: string; shift: PosShiftDetailDto | null }>(
    `/pos/shifts/active${buildQuery({ branchId })}`,
    { accessToken },
  );
}

export async function listPosShifts(
  accessToken: string | null,
  params?: {
    branchId?: string;
    status?: string;
    approvalStatus?: string;
    page?: number;
    limit?: number;
  },
) {
  return apiRequest<PaginatedResponse<CashierShiftDto>>(
    `/pos/shifts${buildQuery((params ?? {}) as Record<string, string | number | undefined>)}`,
    { accessToken },
  );
}

export async function openPosShift(accessToken: string | null, input: OpenCashierShiftInput) {
  return apiRequest<PosShiftDetailDto>('/pos/shifts/open', {
    method: 'POST',
    accessToken,
    body: input,
  });
}

export async function getPosShiftDetail(accessToken: string | null, shiftId: string) {
  return apiRequest<PosShiftDetailDto>(`/pos/shifts/${shiftId}`, { accessToken });
}

export async function createPosCashAdjustment(
  accessToken: string | null,
  shiftId: string,
  input: CreateCashAdjustmentInput,
) {
  return apiRequest<PosShiftDetailDto>(`/pos/shifts/${shiftId}/adjustments`, {
    method: 'POST',
    accessToken,
    body: input,
  });
}

export async function closePosShift(
  accessToken: string | null,
  shiftId: string,
  input: CloseCashierShiftInput,
) {
  return apiRequest<PosShiftDetailDto>(`/pos/shifts/${shiftId}/close`, {
    method: 'POST',
    accessToken,
    body: input,
  });
}

export async function approvePosShift(
  accessToken: string | null,
  shiftId: string,
  input: ApproveCashierShiftInput,
) {
  return apiRequest<PosShiftDetailDto>(`/pos/shifts/${shiftId}/approve`, {
    method: 'POST',
    accessToken,
    body: input,
  });
}

export async function getPosReceipt(accessToken: string | null, bookingId: string) {
  return apiRequest<PosReceiptDto>(`/pos/receipts/${bookingId}`, { accessToken });
}

export async function recordPosReceiptPrint(
  accessToken: string | null,
  bookingId: string,
  input: RecordReceiptPrintInput,
) {
  return apiRequest<PosReceiptDto>(`/pos/receipts/${bookingId}/print`, {
    method: 'POST',
    accessToken,
    body: input,
  });
}

export async function getPosReports(
  accessToken: string | null,
  params?: { branchId?: string; fromDate?: string; toDate?: string },
) {
  return apiRequest<PosBranchReportsDto>(`/pos/reports${buildQuery(params ?? {})}`, {
    accessToken,
  });
}

export async function fetchPosReportsCsv(
  accessToken: string | null,
  params?: { branchId?: string; fromDate?: string; toDate?: string },
): Promise<string> {
  const url = `${publicEnv.NEXT_PUBLIC_API_URL.replace(/\/+$/, '')}/pos/reports/export${buildQuery(params ?? {})}`;
  const res = await fetch(url, {
    credentials: 'include',
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  if (!res.ok) {
    throw new Error(`Failed to export CSV (${res.status}).`);
  }
  return res.text();
}
