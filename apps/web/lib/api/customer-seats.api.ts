import type { SeatHoldGroupDto, ShowtimeSeatMapResponseDto } from '@scenovix/shared';

import { apiRequest } from '@/lib/api-client';

export function getPublicShowtimeSeatMap(showtimeId: string, signal?: AbortSignal) {
  return apiRequest<ShowtimeSeatMapResponseDto>(
    `/public/showtimes/${encodeURIComponent(showtimeId)}/seats`,
    { signal },
  );
}

export function getCurrentCustomerShowtimeHold(
  showtimeId: string,
  accessToken: string | null,
  signal?: AbortSignal,
) {
  return apiRequest<SeatHoldGroupDto | null>(
    `/customer/showtimes/${encodeURIComponent(showtimeId)}/holds/current`,
    {
      accessToken,
      signal,
    },
  );
}

export function getCustomerHoldById(
  holdId: string,
  accessToken: string | null,
  signal?: AbortSignal,
) {
  return apiRequest<SeatHoldGroupDto>(`/customer/holds/${encodeURIComponent(holdId)}`, {
    accessToken,
    signal,
  });
}

export function createCustomerSeatHold(params: {
  showtimeId: string;
  seatIds: string[];
  accessToken: string | null;
  idempotencyKey: string;
}) {
  return apiRequest<SeatHoldGroupDto>(
    `/customer/showtimes/${encodeURIComponent(params.showtimeId)}/holds`,
    {
      method: 'POST',
      accessToken: params.accessToken,
      headers: {
        'Idempotency-Key': params.idempotencyKey,
      },
      body: {
        seatIds: params.seatIds,
        idempotencyKey: params.idempotencyKey,
      },
    },
  );
}

export function extendCustomerSeatHold(params: {
  holdId: string;
  accessToken: string | null;
  idempotencyKey: string;
}) {
  return apiRequest<SeatHoldGroupDto>(
    `/customer/holds/${encodeURIComponent(params.holdId)}/extend`,
    {
      method: 'POST',
      accessToken: params.accessToken,
      headers: {
        'Idempotency-Key': params.idempotencyKey,
      },
      body: {
        idempotencyKey: params.idempotencyKey,
      },
    },
  );
}

export function releaseCustomerSeatHold(params: {
  holdId: string;
  accessToken: string | null;
  idempotencyKey?: string;
}) {
  return apiRequest<{ releasedHoldIds: string[]; showtimeId: string; inventoryVersion: number }>(
    `/customer/holds/${encodeURIComponent(params.holdId)}`,
    {
      method: 'DELETE',
      accessToken: params.accessToken,
      headers: params.idempotencyKey ? { 'Idempotency-Key': params.idempotencyKey } : undefined,
    },
  );
}
