'use client';

import type { AnalyticsFilterQueryDto } from '@scenovix/shared';
import { useQuery } from '@tanstack/react-query';

import {
  type AnalyticsPortalScope,
  fetchAnalyticsOverview,
  fetchBookingFunnelAnalytics,
  fetchBranchComparisons,
  fetchCashierPerformance,
  fetchCheckInAnalytics,
  fetchMoviePerformance,
  fetchPaymentAnalytics,
  fetchRefundAnalytics,
  fetchRevenueAnalytics,
  fetchShowtimeOccupancy,
} from '@/lib/api/analytics.api';
import { useAuth } from '@/providers/auth-provider';

export function useAnalyticsOverview(scope: AnalyticsPortalScope, query: AnalyticsFilterQueryDto) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [scope, 'analytics', 'overview', query],
    enabled: Boolean(isAuthenticated && accessToken),
    queryFn: ({ signal }) => fetchAnalyticsOverview(scope, query, accessToken, signal),
  });
}

export function useRevenueAnalytics(scope: AnalyticsPortalScope, query: AnalyticsFilterQueryDto) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [scope, 'analytics', 'revenue', query],
    enabled: Boolean(isAuthenticated && accessToken),
    queryFn: ({ signal }) => fetchRevenueAnalytics(scope, query, accessToken, signal),
  });
}

export function useBranchComparisonAnalytics(query: AnalyticsFilterQueryDto, enabled = true) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['admin', 'analytics', 'branches', query],
    enabled: Boolean(enabled && isAuthenticated && accessToken),
    queryFn: ({ signal }) => fetchBranchComparisons(query, accessToken, signal),
  });
}

export function useMoviePerformanceAnalytics(
  scope: AnalyticsPortalScope,
  query: AnalyticsFilterQueryDto,
) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [scope, 'analytics', 'movies', query],
    enabled: Boolean(isAuthenticated && accessToken),
    queryFn: ({ signal }) => fetchMoviePerformance(scope, query, accessToken, signal),
  });
}

export function useShowtimeOccupancyAnalytics(
  scope: AnalyticsPortalScope,
  query: AnalyticsFilterQueryDto,
) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [scope, 'analytics', 'showtimes', query],
    enabled: Boolean(isAuthenticated && accessToken),
    queryFn: ({ signal }) => fetchShowtimeOccupancy(scope, query, accessToken, signal),
  });
}

export function useBookingFunnelAnalytics(
  scope: AnalyticsPortalScope,
  query: AnalyticsFilterQueryDto,
) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [scope, 'analytics', 'bookings', query],
    enabled: Boolean(isAuthenticated && accessToken),
    queryFn: ({ signal }) => fetchBookingFunnelAnalytics(scope, query, accessToken, signal),
  });
}

export function usePaymentAnalytics(scope: AnalyticsPortalScope, query: AnalyticsFilterQueryDto) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [scope, 'analytics', 'payments', query],
    enabled: Boolean(isAuthenticated && accessToken),
    queryFn: ({ signal }) => fetchPaymentAnalytics(scope, query, accessToken, signal),
  });
}

export function useRefundAnalytics(scope: AnalyticsPortalScope, query: AnalyticsFilterQueryDto) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [scope, 'analytics', 'refunds', query],
    enabled: Boolean(isAuthenticated && accessToken),
    queryFn: ({ signal }) => fetchRefundAnalytics(scope, query, accessToken, signal),
  });
}

export function useCashierPerformanceAnalytics(
  scope: AnalyticsPortalScope,
  query: AnalyticsFilterQueryDto,
) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [scope, 'analytics', 'cashiers', query],
    enabled: Boolean(isAuthenticated && accessToken),
    queryFn: ({ signal }) => fetchCashierPerformance(scope, query, accessToken, signal),
  });
}

export function useCheckInAnalytics(scope: AnalyticsPortalScope, query: AnalyticsFilterQueryDto) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [scope, 'analytics', 'checkins', query],
    enabled: Boolean(isAuthenticated && accessToken),
    queryFn: ({ signal }) => fetchCheckInAnalytics(scope, query, accessToken, signal),
  });
}
