import type {
  AuthTokenResponse,
  CustomerRegisterInput,
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
} from '@scenovix/shared';

import { apiRequest } from '@/lib/api-client';

export function customerLoginRequest(payload: LoginInput) {
  return apiRequest<AuthTokenResponse>('/auth/customer/login', {
    method: 'POST',
    body: payload,
  });
}

export function customerRegisterRequest(payload: CustomerRegisterInput) {
  return apiRequest('/auth/customer/register', {
    method: 'POST',
    body: {
      fullName: payload.fullName,
      email: payload.email,
      phone: payload.phone ? payload.phone : undefined,
      password: payload.password,
      confirmPassword: payload.confirmPassword,
    },
  });
}

export function customerForgotPasswordRequest(payload: ForgotPasswordInput) {
  return apiRequest<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: payload,
  });
}

export function customerResetPasswordRequest(payload: ResetPasswordInput) {
  return apiRequest<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    body: payload,
  });
}

export function customerResendVerificationRequest(email: string) {
  return apiRequest<{ message: string }>('/auth/resend-verification', {
    method: 'POST',
    body: { email },
  });
}
