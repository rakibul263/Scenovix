import type {
  BookingDetailDto,
  BookingPriceBreakdownDto,
  BookingRefundDto,
  BookingSummaryDto,
  CancellationPolicySnapshotDto,
  CheckoutOptionsDto,
  PaginatedResponse,
  PaymentInitiationResultDto,
  PaymentMethodValue,
  PaymentStatusValue,
  PaymentVerificationResultDto,
} from '@scenovix/shared';

import { apiRequest } from '../api-client';

export interface BookingQuoteResponse {
  holdGroupId: string;
  showtimeId: string;
  expiresAt: string;
  breakdown: BookingPriceBreakdownDto;
  cancellationPolicy: CancellationPolicySnapshotDto;
}

export interface BookingPaymentStatusResponse {
  bookingId: string;
  bookingReference: string;
  bookingStatus: string;
  paymentStatus: PaymentStatusValue;
  requiresManualReview: boolean;
  reconciliationNote: string | null;
  totalAmount: string;
  currency: string;
  expiresAt: string | null;
  confirmedAt: string | null;
  latestPayment: {
    id: string;
    provider: string;
    paymentMethod: PaymentMethodValue;
    status: PaymentStatusValue;
    providerReference: string | null;
    failureReason: string | null;
    paidAt: string | null;
    verifiedAt: string | null;
  } | null;
}

export async function quoteBookingPrice(params: {
  holdGroupId: string;
  showtimeId: string;
  promoCode?: string;
  accessToken: string | null;
}): Promise<BookingQuoteResponse> {
  return apiRequest<BookingQuoteResponse>('/customer/bookings/quote', {
    method: 'POST',
    accessToken: params.accessToken,
    body: {
      holdGroupId: params.holdGroupId,
      showtimeId: params.showtimeId,
      ...(params.promoCode?.trim() ? { promoCode: params.promoCode.trim().toUpperCase() } : {}),
    },
  });
}

export async function createBookingFromHold(params: {
  holdGroupId: string;
  showtimeId: string;
  promoCode?: string;
  accessToken: string | null;
  idempotencyKey: string;
}): Promise<BookingDetailDto> {
  return apiRequest<BookingDetailDto>('/customer/bookings', {
    method: 'POST',
    accessToken: params.accessToken,
    headers: {
      'Idempotency-Key': params.idempotencyKey,
    },
    body: {
      holdGroupId: params.holdGroupId,
      showtimeId: params.showtimeId,
      ...(params.promoCode?.trim() ? { promoCode: params.promoCode.trim().toUpperCase() } : {}),
      idempotencyKey: params.idempotencyKey,
    },
  });
}

export async function listMyBookings(params: {
  page?: number;
  limit?: number;
  status?: string;
  accessToken: string | null;
  signal?: AbortSignal;
}): Promise<PaginatedResponse<BookingSummaryDto>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.status) query.set('status', params.status);

  const qs = query.toString();
  return apiRequest<PaginatedResponse<BookingSummaryDto>>(
    `/customer/bookings${qs ? `?${qs}` : ''}`,
    {
      accessToken: params.accessToken,
      signal: params.signal,
    },
  );
}

export async function getMyBookingDetail(
  bookingId: string,
  accessToken: string | null,
  signal?: AbortSignal,
): Promise<BookingDetailDto> {
  return apiRequest<BookingDetailDto>(`/customer/bookings/${encodeURIComponent(bookingId)}`, {
    accessToken,
    signal,
  });
}

export async function cancelUnpaidBooking(params: {
  bookingId: string;
  reason?: string;
  accessToken: string | null;
}): Promise<BookingDetailDto> {
  return apiRequest<BookingDetailDto>(
    `/customer/bookings/${encodeURIComponent(params.bookingId)}/cancel`,
    {
      method: 'POST',
      accessToken: params.accessToken,
      body: params.reason ? { reason: params.reason } : {},
    },
  );
}

export async function getCustomerCheckoutOptions(
  accessToken: string | null,
  signal?: AbortSignal,
): Promise<CheckoutOptionsDto> {
  return apiRequest<CheckoutOptionsDto>('/customer/checkout-options', {
    accessToken,
    signal,
  });
}

export async function initiateBookingPayment(params: {
  bookingId: string;
  paymentMethod: PaymentMethodValue;
  accessToken: string | null;
  idempotencyKey: string;
}): Promise<PaymentInitiationResultDto> {
  return apiRequest<PaymentInitiationResultDto>(
    `/customer/bookings/${encodeURIComponent(params.bookingId)}/payment`,
    {
      method: 'POST',
      accessToken: params.accessToken,
      headers: {
        'Idempotency-Key': params.idempotencyKey,
      },
      body: {
        paymentMethod: params.paymentMethod,
        idempotencyKey: params.idempotencyKey,
      },
    },
  );
}

export async function verifyBookingPayment(params: {
  bookingId: string;
  paymentId?: string;
  provider?: string;
  providerReference?: string;
  valId?: string;
  simulatedOutcome?: 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'PENDING';
  accessToken: string | null;
}): Promise<PaymentVerificationResultDto> {
  return apiRequest<PaymentVerificationResultDto>(
    `/customer/bookings/${encodeURIComponent(params.bookingId)}/payment/verify`,
    {
      method: 'POST',
      accessToken: params.accessToken,
      body: {
        ...(params.paymentId ? { paymentId: params.paymentId } : {}),
        ...(params.provider ? { provider: params.provider } : {}),
        ...(params.providerReference ? { providerReference: params.providerReference } : {}),
        ...(params.valId ? { valId: params.valId } : {}),
        ...(params.simulatedOutcome ? { simulatedOutcome: params.simulatedOutcome } : {}),
      },
    },
  );
}

export async function getBookingPaymentStatus(
  bookingId: string,
  accessToken: string | null,
  signal?: AbortSignal,
): Promise<BookingPaymentStatusResponse> {
  return apiRequest<BookingPaymentStatusResponse>(
    `/customer/bookings/${encodeURIComponent(bookingId)}/payment-status`,
    {
      accessToken,
      signal,
    },
  );
}

export async function requestBookingRefund(params: {
  bookingId: string;
  reason: string;
  amount?: string;
  accessToken: string | null;
  idempotencyKey: string;
}): Promise<BookingRefundDto> {
  return apiRequest<BookingRefundDto>(
    `/customer/bookings/${encodeURIComponent(params.bookingId)}/refunds`,
    {
      method: 'POST',
      accessToken: params.accessToken,
      headers: {
        'Idempotency-Key': params.idempotencyKey,
      },
      body: {
        reason: params.reason,
        ...(params.amount ? { amount: params.amount } : {}),
        idempotencyKey: params.idempotencyKey,
      },
    },
  );
}

export async function completeSandboxGatewayOutcome(params: {
  providerReference: string;
  outcome: 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'PENDING';
  bookingId?: string;
  paymentId?: string;
}): Promise<{ received: boolean; duplicate: boolean; verified: boolean }> {
  return apiRequest<{ received: boolean; duplicate: boolean; verified: boolean }>(
    `/payments/sandbox/${encodeURIComponent(params.providerReference)}/complete`,
    {
      method: 'POST',
      body: {
        outcome: params.outcome,
        ...(params.bookingId ? { bookingId: params.bookingId } : {}),
        ...(params.paymentId ? { paymentId: params.paymentId } : {}),
      },
    },
  );
}
