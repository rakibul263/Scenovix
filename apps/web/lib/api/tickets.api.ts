import type {
  BranchEntryPolicyDto,
  CustomerTicketDetailDto,
  CustomerTicketSummaryDto,
  PaginatedResponse,
  PosTicketLookupItemDto,
  PosTicketScanLogDto,
  PosTicketVerificationResultDto,
  TicketScanResultCode,
  TicketStatusValue,
  UpdateBranchEntryPolicyInput,
  VerifyTicketManualInput,
  VerifyTicketQrInput,
  VoidTicketInput,
} from '@scenovix/shared';

import { ApiClientError, apiRequest } from '../api-client';
import { publicEnv } from '../env';

export interface PublicTicketInspectionDto {
  valid: boolean;
  resultCode: TicketScanResultCode;
  message: string;
  ticketStatus: TicketStatusValue | null;
  ticketNumber: string | null;
  bookingReference: string | null;
  movieTitle: string | null;
  branchName: string | null;
  cinemaName: string | null;
  screenName: string | null;
  showtimeStart: string | null;
  branchTimezone: string | null;
  seatLabel: string | null;
  seatCategory: string | null;
  entryWindowOpenAt: string | null;
  entryWindowCloseAt: string | null;
}

export async function listCustomerTickets(
  accessToken: string | null,
  params?: { status?: TicketStatusValue; bookingId?: string },
) {
  const sp = new URLSearchParams();
  if (params?.status) sp.set('status', params.status);
  if (params?.bookingId) sp.set('bookingId', params.bookingId);
  const qs = sp.toString();
  return apiRequest<CustomerTicketSummaryDto[]>(`/customer/tickets${qs ? `?${qs}` : ''}`, {
    accessToken,
  });
}

export async function getCustomerBookingTickets(accessToken: string | null, bookingId: string) {
  return apiRequest<{
    bookingId: string;
    bookingReference: string;
    tickets: CustomerTicketDetailDto[];
  }>(`/customer/tickets/booking/${bookingId}`, { accessToken });
}

export async function getCustomerTicketDetail(accessToken: string | null, ticketId: string) {
  return apiRequest<CustomerTicketDetailDto>(`/customer/tickets/${ticketId}`, { accessToken });
}

export async function downloadCustomerTicketPdf(
  accessToken: string | null,
  ticketId: string,
  ticketNumber: string,
): Promise<void> {
  const headers = new Headers();
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  const response = await fetch(
    `${publicEnv.NEXT_PUBLIC_API_URL}/customer/tickets/${ticketId}/pdf`,
    {
      method: 'GET',
      credentials: 'include',
      headers,
    },
  );
  if (!response.ok) {
    throw new ApiClientError('Failed to download ticket PDF.', response.status);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `scenovix-ticket-${ticketNumber}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function inspectPublicTicketToken(token: string) {
  return apiRequest<PublicTicketInspectionDto>(
    `/public/tickets/verify/${encodeURIComponent(token)}`,
  );
}

export async function verifyPosTicketQr(accessToken: string | null, input: VerifyTicketQrInput) {
  return apiRequest<PosTicketVerificationResultDto>('/pos/tickets/verify', {
    method: 'POST',
    accessToken,
    body: input,
  });
}

export async function verifyPosTicketManual(
  accessToken: string | null,
  input: VerifyTicketManualInput,
) {
  return apiRequest<PosTicketVerificationResultDto>('/pos/tickets/verify-manual', {
    method: 'POST',
    accessToken,
    body: input,
  });
}

export async function lookupPosTickets(
  accessToken: string | null,
  params: { query: string; branchId?: string },
) {
  const sp = new URLSearchParams({ query: params.query });
  if (params.branchId) sp.set('branchId', params.branchId);
  return apiRequest<PosTicketLookupItemDto[]>(`/pos/tickets/lookup?${sp.toString()}`, {
    accessToken,
  });
}

export async function listPosTicketScanLogs(
  accessToken: string | null,
  params?: { branchId?: string; page?: number; limit?: number; resultCode?: string },
) {
  const sp = new URLSearchParams();
  if (params?.branchId) sp.set('branchId', params.branchId);
  if (params?.page) sp.set('page', String(params.page));
  if (params?.limit) sp.set('limit', String(params.limit));
  if (params?.resultCode) sp.set('resultCode', params.resultCode);
  const qs = sp.toString();
  return apiRequest<PaginatedResponse<PosTicketScanLogDto>>(
    `/pos/tickets/scan-logs${qs ? `?${qs}` : ''}`,
    { accessToken },
  );
}

export async function voidPosTicket(
  accessToken: string | null,
  ticketId: string,
  input: VoidTicketInput,
) {
  return apiRequest<{ id: string; ticketNumber: string; status: TicketStatusValue }>(
    `/pos/tickets/${ticketId}/void`,
    {
      method: 'POST',
      accessToken,
      body: input,
    },
  );
}

export async function getBranchEntryPolicy(accessToken: string | null, branchId: string) {
  return apiRequest<BranchEntryPolicyDto>(`/pos/tickets/entry-policy/${branchId}`, {
    accessToken,
  });
}

export async function updateBranchEntryPolicy(
  accessToken: string | null,
  branchId: string,
  input: UpdateBranchEntryPolicyInput,
) {
  return apiRequest<BranchEntryPolicyDto>(`/pos/tickets/entry-policy/${branchId}`, {
    method: 'PUT',
    accessToken,
    body: input,
  });
}
