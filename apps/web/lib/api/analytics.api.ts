import type {
  AnalyticsExportFormat,
  AnalyticsFilterQueryDto,
  AnalyticsOverviewDto,
  AnalyticsReportDataset,
  BookingFunnelAnalyticsDto,
  BranchComparisonItemDto,
  CashierPerformanceItemDto,
  CheckInAnalyticsDto,
  MoviePerformanceItemDto,
  PaymentMethodAnalyticsItemDto,
  RefundAnalyticsDto,
  RevenueAnalyticsDto,
  ShowtimeOccupancyItemDto,
} from '@scenovix/shared';

import { ApiClientError, apiRequest } from '@/lib/api-client';
import { publicEnv } from '@/lib/env';

export type AnalyticsPortalScope = 'admin' | 'pos';

function buildQueryString(
  query: AnalyticsFilterQueryDto & {
    format?: AnalyticsExportFormat;
    dataset?: AnalyticsReportDataset;
  },
): string {
  const qs = new URLSearchParams();
  if (query.preset) qs.set('preset', query.preset);
  if (query.fromDate) qs.set('fromDate', query.fromDate);
  if (query.toDate) qs.set('toDate', query.toDate);
  if (query.branchId) qs.set('branchId', query.branchId);
  if (query.movieId) qs.set('movieId', query.movieId);
  if (query.cinemaId) qs.set('cinemaId', query.cinemaId);
  if (query.channel && query.channel !== 'ALL') qs.set('channel', query.channel);
  if (query.currency) qs.set('currency', query.currency);
  if (query.timezone) qs.set('timezone', query.timezone);
  if (query.granularity) qs.set('granularity', query.granularity);
  if (query.format) qs.set('format', query.format);
  if (query.dataset) qs.set('dataset', query.dataset);
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export async function fetchAnalyticsOverview(
  scope: AnalyticsPortalScope,
  query: AnalyticsFilterQueryDto,
  accessToken?: string | null,
  signal?: AbortSignal,
): Promise<AnalyticsOverviewDto> {
  return apiRequest<AnalyticsOverviewDto>(
    `/${scope}/analytics/overview${buildQueryString(query)}`,
    { accessToken, signal },
  );
}

export async function fetchRevenueAnalytics(
  scope: AnalyticsPortalScope,
  query: AnalyticsFilterQueryDto,
  accessToken?: string | null,
  signal?: AbortSignal,
): Promise<RevenueAnalyticsDto> {
  return apiRequest<RevenueAnalyticsDto>(`/${scope}/analytics/revenue${buildQueryString(query)}`, {
    accessToken,
    signal,
  });
}

export async function fetchBranchComparisons(
  query: AnalyticsFilterQueryDto,
  accessToken?: string | null,
  signal?: AbortSignal,
): Promise<BranchComparisonItemDto[]> {
  return apiRequest<BranchComparisonItemDto[]>(
    `/admin/analytics/branches${buildQueryString(query)}`,
    { accessToken, signal },
  );
}

export async function fetchMoviePerformance(
  scope: AnalyticsPortalScope,
  query: AnalyticsFilterQueryDto,
  accessToken?: string | null,
  signal?: AbortSignal,
): Promise<MoviePerformanceItemDto[]> {
  return apiRequest<MoviePerformanceItemDto[]>(
    `/${scope}/analytics/movies${buildQueryString(query)}`,
    { accessToken, signal },
  );
}

export async function fetchShowtimeOccupancy(
  scope: AnalyticsPortalScope,
  query: AnalyticsFilterQueryDto,
  accessToken?: string | null,
  signal?: AbortSignal,
): Promise<ShowtimeOccupancyItemDto[]> {
  return apiRequest<ShowtimeOccupancyItemDto[]>(
    `/${scope}/analytics/showtimes${buildQueryString(query)}`,
    { accessToken, signal },
  );
}

export async function fetchBookingFunnelAnalytics(
  scope: AnalyticsPortalScope,
  query: AnalyticsFilterQueryDto,
  accessToken?: string | null,
  signal?: AbortSignal,
): Promise<BookingFunnelAnalyticsDto> {
  return apiRequest<BookingFunnelAnalyticsDto>(
    `/${scope}/analytics/bookings${buildQueryString(query)}`,
    { accessToken, signal },
  );
}

export async function fetchPaymentAnalytics(
  scope: AnalyticsPortalScope,
  query: AnalyticsFilterQueryDto,
  accessToken?: string | null,
  signal?: AbortSignal,
): Promise<PaymentMethodAnalyticsItemDto[]> {
  return apiRequest<PaymentMethodAnalyticsItemDto[]>(
    `/${scope}/analytics/payments${buildQueryString(query)}`,
    { accessToken, signal },
  );
}

export async function fetchRefundAnalytics(
  scope: AnalyticsPortalScope,
  query: AnalyticsFilterQueryDto,
  accessToken?: string | null,
  signal?: AbortSignal,
): Promise<RefundAnalyticsDto> {
  return apiRequest<RefundAnalyticsDto>(`/${scope}/analytics/refunds${buildQueryString(query)}`, {
    accessToken,
    signal,
  });
}

export async function fetchCashierPerformance(
  scope: AnalyticsPortalScope,
  query: AnalyticsFilterQueryDto,
  accessToken?: string | null,
  signal?: AbortSignal,
): Promise<CashierPerformanceItemDto[]> {
  return apiRequest<CashierPerformanceItemDto[]>(
    `/${scope}/analytics/cashiers${buildQueryString(query)}`,
    { accessToken, signal },
  );
}

export async function fetchCheckInAnalytics(
  scope: AnalyticsPortalScope,
  query: AnalyticsFilterQueryDto,
  accessToken?: string | null,
  signal?: AbortSignal,
): Promise<CheckInAnalyticsDto> {
  return apiRequest<CheckInAnalyticsDto>(`/${scope}/analytics/checkins${buildQueryString(query)}`, {
    accessToken,
    signal,
  });
}

export async function downloadAnalyticsExport(params: {
  scope: AnalyticsPortalScope;
  dataset: AnalyticsReportDataset;
  format: AnalyticsExportFormat;
  query: AnalyticsFilterQueryDto;
  accessToken?: string | null;
}): Promise<{ blob: Blob; filename: string }> {
  const qs = buildQueryString({
    ...params.query,
    dataset: params.dataset,
    format: params.format,
  });

  const headers = new Headers();
  if (params.accessToken) {
    headers.set('Authorization', `Bearer ${params.accessToken}`);
  }

  const endpoint = params.scope === 'admin' ? '/admin/reports/export' : '/pos/analytics/export';

  const response = await fetch(`${publicEnv.NEXT_PUBLIC_API_URL}${endpoint}${qs}`, {
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    throw new ApiClientError(
      `Failed to export ${params.format.toUpperCase()} report`,
      response.status,
    );
  }

  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename = match?.[1] ?? `scenovix-${params.dataset}-${params.scope}.${params.format}`;
  const blob = await response.blob();
  return { blob, filename };
}
