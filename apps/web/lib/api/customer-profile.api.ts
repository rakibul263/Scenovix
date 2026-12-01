import type {
  AuthSessionDto,
  CustomerChangePasswordInput,
  CustomerProfileDto,
  CustomerProfileUpdateInput,
} from '@scenovix/shared';

import { apiRequest } from '@/lib/api-client';

export function getCustomerProfile(accessToken: string | null, signal?: AbortSignal) {
  return apiRequest<CustomerProfileDto>('/customer/account/profile', {
    accessToken,
    signal,
  });
}

export function updateCustomerProfile(
  accessToken: string | null,
  payload: CustomerProfileUpdateInput,
) {
  return apiRequest<CustomerProfileDto>('/customer/account/profile', {
    method: 'PATCH',
    accessToken,
    body: payload,
  });
}

export function changeCustomerPassword(
  accessToken: string | null,
  payload: CustomerChangePasswordInput,
) {
  return apiRequest<{ message: string; revokedOtherSessionsCount: number }>(
    '/customer/account/change-password',
    {
      method: 'POST',
      accessToken,
      body: payload,
    },
  );
}

export function listCustomerSessions(accessToken: string | null, signal?: AbortSignal) {
  return apiRequest<AuthSessionDto[]>('/sessions', {
    accessToken,
    signal,
  });
}

export function revokeCustomerSession(accessToken: string | null, sessionId: string) {
  return apiRequest<{ success: boolean; message: string }>(
    `/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: 'DELETE',
      accessToken,
    },
  );
}
