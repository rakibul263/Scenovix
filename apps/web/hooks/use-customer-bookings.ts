'use client';

import { useQuery } from '@tanstack/react-query';

import {
  getBookingPaymentStatus,
  getMyBookingDetail,
  listMyBookings,
} from '@/lib/api/customer-bookings.api';
import { isValidUuid } from '@/lib/navigation-security';
import { useAuth } from '@/providers/auth-provider';

export function useCustomerBookings(params?: { page?: number; limit?: number; status?: string }) {
  const { accessToken, isAuthenticated } = useAuth();

  return useQuery({
    queryKey: [
      'customer',
      'bookings',
      params?.page ?? 1,
      params?.limit ?? 10,
      params?.status ?? 'ALL',
    ],
    enabled: isAuthenticated && Boolean(accessToken),
    queryFn: ({ signal }) =>
      listMyBookings({
        page: params?.page ?? 1,
        limit: params?.limit ?? 10,
        status: params?.status,
        accessToken,
        signal,
      }),
  });
}

export function useCustomerBookingDetail(
  bookingId: string,
  onServerNow?: (serverNowIso: string) => void,
) {
  const { accessToken, isAuthenticated } = useAuth();
  const validId = isValidUuid(bookingId);

  return useQuery({
    queryKey: ['customer', 'booking-detail', bookingId],
    enabled: validId && isAuthenticated && Boolean(accessToken),
    queryFn: async ({ signal }) => {
      const detail = await getMyBookingDetail(bookingId, accessToken, signal);
      if (detail.serverNow && onServerNow) {
        onServerNow(detail.serverNow);
      }
      return detail;
    },
    retry: (count, err) => {
      const code = (err as { statusCode?: number })?.statusCode;
      if (code === 404 || code === 403 || code === 400) return false;
      return count < 1;
    },
  });
}

export function useCustomerBookingPaymentStatus(bookingId: string, enabled = true) {
  const { accessToken, isAuthenticated } = useAuth();
  const validId = isValidUuid(bookingId);

  return useQuery({
    queryKey: ['customer', 'booking-payment-status', bookingId],
    enabled: enabled && validId && isAuthenticated && Boolean(accessToken),
    queryFn: ({ signal }) => getBookingPaymentStatus(bookingId, accessToken, signal),
  });
}
