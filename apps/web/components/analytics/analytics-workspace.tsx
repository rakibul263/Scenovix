'use client';

import {
  type AnalyticsDatePreset,
  type AnalyticsExportFormat,
  type AnalyticsFilterQueryDto,
  type AnalyticsGranularity,
  type AnalyticsReportDataset,
  formatMoney,
} from '@scenovix/shared';
import {
  BarChart3,
  Building2,
  CreditCard,
  Download,
  FileSpreadsheet,
  Film,
  Funnel,
  QrCode,
  RefreshCw,
  RotateCcw,
  Ticket,
  Users,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  useAnalyticsOverview,
  useBookingFunnelAnalytics,
  useBranchComparisonAnalytics,
  useCashierPerformanceAnalytics,
  useCheckInAnalytics,
  useMoviePerformanceAnalytics,
  usePaymentAnalytics,
  useRefundAnalytics,
  useRevenueAnalytics,
  useShowtimeOccupancyAnalytics,
} from '@/hooks/use-analytics';
import { type AnalyticsPortalScope, downloadAnalyticsExport } from '@/lib/api/analytics.api';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';

export type AnalyticsTabKey =
  | 'overview'
  | 'revenue'
  | 'branches'
  | 'movies'
  | 'showtimes'
  | 'bookings'
  | 'payments'
  | 'refunds'
  | 'cashiers'
  | 'checkins'
  | 'exports';

const PRESET_OPTIONS: Array<{ value: AnalyticsDatePreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'custom', label: 'Custom' },
];

const DATASET_LABELS: Array<{ value: AnalyticsReportDataset; label: string; description: string }> =
  [
    {
      value: 'overview',
      label: 'Executive Summary',
      description: 'Multi-currency gross, discounts, fees, tax, refunds, net revenue, and AOV.',
    },
    {
      value: 'revenue',
      label: 'Revenue Time Series',
      description: 'Daily/weekly/monthly revenue splits across Online & POS channels.',
    },
    {
      value: 'branches',
      label: 'Branch Comparisons',
      description: 'Cross-branch revenue, occupancy, check-in attendance, and refund rates.',
    },
    {
      value: 'movies',
      label: 'Movie Performance',
      description: 'Box office revenue, tickets sold, occupancy, and attendance per title.',
    },
    {
      value: 'showtimes',
      label: 'Showtime Occupancy',
      description: 'Showtime-by-showtime capacity against historical pinned layout versions.',
    },
    {
      value: 'bookings',
      label: 'Booking Funnel',
      description: 'Conversion, cancellation, expiration, and hold-to-booking telemetry.',
    },
    {
      value: 'payments',
      label: 'Payment Methods',
      description: 'Attempt counts, settled volume, and success rates by method & provider.',
    },
    {
      value: 'refunds',
      label: 'Refunds Ledger',
      description: 'Detailed refund history, reason distribution, and settlement states.',
    },
    {
      value: 'cashiers',
      label: 'Cashier & Variance',
      description: 'Shift sales by payment tender, expected vs actual cash, and variance.',
    },
    {
      value: 'checkins',
      label: 'Entry Check-Ins',
      description: 'Ticket attendance conversion, gate scan attempts, and rejection reasons.',
    },
  ];

function AnalyticsWorkspaceInner({
  scope,
  initialTab = 'overview',
}: {
  scope: AnalyticsPortalScope;
  initialTab?: AnalyticsTabKey;
}) {
  const { accessToken } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<AnalyticsTabKey>(initialTab);
  const [preset, setPreset] = useState<AnalyticsDatePreset>(
    (searchParams.get('preset') as AnalyticsDatePreset) || '7d',
  );
  const [fromDate, setFromDate] = useState(searchParams.get('fromDate') ?? '');
  const [toDate, setToDate] = useState(searchParams.get('toDate') ?? '');
  const [channel, setChannel] = useState<'ALL' | 'ONLINE' | 'POS'>(
    (searchParams.get('channel') as 'ALL' | 'ONLINE' | 'POS') || 'ALL',
  );
  const [granularity, setGranularity] = useState<AnalyticsGranularity>(
    (searchParams.get('granularity') as AnalyticsGranularity) || 'day',
  );
  const [branchIdFilter, setBranchIdFilter] = useState(searchParams.get('branchId') ?? '');

  const [exportDataset, setExportDataset] = useState<AnalyticsReportDataset>('overview');
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<AnalyticsExportFormat | null>(null);

  const query = useMemo<AnalyticsFilterQueryDto>(() => {
    const q: AnalyticsFilterQueryDto = {
      preset,
      channel,
      granularity,
    };
    if (preset === 'custom' && fromDate) q.fromDate = fromDate;
    if (preset === 'custom' && toDate) q.toDate = toDate;
    if (scope === 'admin' && branchIdFilter) q.branchId = branchIdFilter;
    return q;
  }, [branchIdFilter, channel, fromDate, granularity, preset, scope, toDate]);

  const overviewQuery = useAnalyticsOverview(scope, query);
  const revenueQuery = useRevenueAnalytics(scope, query);
  const branchQuery = useBranchComparisonAnalytics(query, scope === 'admin');
  const moviesQuery = useMoviePerformanceAnalytics(scope, query);
  const showtimesQuery = useShowtimeOccupancyAnalytics(scope, query);
  const funnelQuery = useBookingFunnelAnalytics(scope, query);
  const paymentsQuery = usePaymentAnalytics(scope, query);
  const refundsQuery = useRefundAnalytics(scope, query);
  const cashiersQuery = useCashierPerformanceAnalytics(scope, query);
  const checkinsQuery = useCheckInAnalytics(scope, query);

  const tabs: Array<{ key: AnalyticsTabKey; label: string; icon: typeof BarChart3 }> =
    useMemo(() => {
      const base: Array<{ key: AnalyticsTabKey; label: string; icon: typeof BarChart3 }> = [
        { key: 'overview', label: 'Overview', icon: BarChart3 },
        { key: 'revenue', label: 'Revenue', icon: CreditCard },
        ...(scope === 'admin'
          ? [{ key: 'branches' as const, label: 'Branches', icon: Building2 }]
          : []),
        { key: 'movies', label: 'Movies', icon: Film },
        { key: 'showtimes', label: 'Showtimes', icon: Ticket },
        { key: 'bookings', label: 'Funnel', icon: Funnel },
        { key: 'payments', label: 'Payments', icon: CreditCard },
        { key: 'refunds', label: 'Refunds', icon: RotateCcw },
        { key: 'cashiers', label: 'Cashiers', icon: Users },
        { key: 'checkins', label: 'Check-Ins', icon: QrCode },
        { key: 'exports', label: 'Export Center', icon: FileSpreadsheet },
      ];
      return base;
    }, [scope]);

  const syncUrlParams = (nextPreset: AnalyticsDatePreset, nextFrom: string, nextTo: string) => {
    const params = new URLSearchParams();
    params.set('preset', nextPreset);
    if (nextPreset === 'custom' && nextFrom) params.set('fromDate', nextFrom);
    if (nextPreset === 'custom' && nextTo) params.set('toDate', nextTo);
    if (channel !== 'ALL') params.set('channel', channel);
    if (granularity !== 'day') params.set('granularity', granularity);
    if (scope === 'admin' && branchIdFilter) params.set('branchId', branchIdFilter);
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  const triggerDownload = async (
    dataset: AnalyticsReportDataset,
    format: AnalyticsExportFormat,
  ) => {
    setExportError(null);
    setExportStatus(null);
    setExportingFormat(format);
    try {
      const { blob, filename } = await downloadAnalyticsExport({
        scope,
        dataset,
        format,
        query,
        accessToken,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setExportStatus(`Downloaded ${filename}`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Report export failed.');
    } finally {
      setExportingFormat(null);
    }
  };

  const overview = overviewQuery.data;
  const revenue = revenueQuery.data;
  const branchesList = branchQuery.data ?? [];
  const moviesList = moviesQuery.data ?? [];
  const showtimesList = showtimesQuery.data ?? [];
  const funnel = funnelQuery.data;
  const paymentsList = paymentsQuery.data ?? [];
  const refundsData = refundsQuery.data;
  const cashiersList = cashiersQuery.data ?? [];
  const checkinsData = checkinsQuery.data;

  const maxTrendMinor = useMemo(() => {
    const items = revenue?.trend ?? [];
    return items.reduce((max, item) => Math.max(max, Number(item.grossRevenue) || 0), 0);
  }, [revenue?.trend]);

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <Card>
        <CardContent className="flex flex-col gap-4 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESET_OPTIONS.map((opt) => (
                <Button
                  key={opt.value}
                  type="button"
                  size="xs"
                  variant={preset === opt.value ? 'default' : 'outline'}
                  onClick={() => {
                    setPreset(opt.value);
                    syncUrlParams(opt.value, fromDate, toDate);
                  }}
                >
                  {opt.label}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['ALL', 'ONLINE', 'POS'] as const).map((ch) => (
                <Button
                  key={ch}
                  type="button"
                  size="xs"
                  variant={channel === ch ? 'default' : 'outline'}
                  onClick={() => setChannel(ch)}
                >
                  {ch}
                </Button>
              ))}

              <select
                aria-label="Trend granularity"
                value={granularity}
                onChange={(e) => setGranularity(e.target.value as AnalyticsGranularity)}
                className="border-border bg-background h-8 rounded-md border px-2 text-xs"
              >
                <option value="day">Daily</option>
                <option value="week">Weekly</option>
                <option value="month">Monthly</option>
              </select>

              {scope === 'admin' && branchesList.length > 0 ? (
                <select
                  aria-label="Filter by branch"
                  value={branchIdFilter}
                  onChange={(e) => setBranchIdFilter(e.target.value)}
                  className="border-border bg-background h-8 rounded-md border px-2 text-xs"
                >
                  <option value="">All Branches</option>
                  {branchesList.map((b) => (
                    <option key={b.branchId} value={b.branchId}>
                      {b.branchCode} · {b.branchName} ({b.currency})
                    </option>
                  ))}
                </select>
              ) : null}

              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => void overviewQuery.refetch()}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh
              </Button>
            </div>
          </div>

          {preset === 'custom' ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-muted-foreground text-xs">
                From{' '}
                <Input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    syncUrlParams('custom', e.target.value, toDate);
                  }}
                  className="ml-1 inline-block h-8 w-40 text-xs"
                />
              </label>
              <label className="text-muted-foreground text-xs">
                To{' '}
                <Input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    syncUrlParams('custom', fromDate, e.target.value);
                  }}
                  className="ml-1 inline-block h-8 w-40 text-xs"
                />
              </label>
            </div>
          ) : null}

          <div className="border-border flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <div className="flex flex-wrap gap-1">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <Button
                    key={tab.key}
                    type="button"
                    size="xs"
                    variant={activeTab === tab.key ? 'default' : 'ghost'}
                    onClick={() => setActiveTab(tab.key)}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {tab.label}
                  </Button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['csv', 'xlsx', 'pdf'] as const).map((fmt) => (
                <Button
                  key={fmt}
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={exportingFormat !== null}
                  onClick={() =>
                    void triggerDownload(
                      activeTab === 'exports' || activeTab === 'overview'
                        ? exportDataset
                        : (activeTab as AnalyticsReportDataset),
                      fmt,
                    )
                  }
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  {exportingFormat === fmt ? '...' : fmt.toUpperCase()}
                </Button>
              ))}
            </div>
          </div>

          {exportStatus ? <p className="text-xs text-emerald-400">{exportStatus}</p> : null}
          {exportError ? <p className="text-xs text-rose-400">{exportError}</p> : null}
        </CardContent>
      </Card>

      {overviewQuery.isError ? (
        <Card className="border-rose-500/40">
          <CardContent className="py-6 text-sm text-rose-400">
            Unable to load authoritative analytics for the selected scope or filter.
          </CardContent>
        </Card>
      ) : null}

      {/* Overview Tab */}
      {activeTab === 'overview' && overview ? (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Settled Bookings</CardDescription>
                <CardTitle className="text-2xl">{overview.kpis.totalSettledBookings}</CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground text-xs">
                Growth vs prev:{' '}
                {overview.kpis.previousPeriod.bookingGrowthPct !== null
                  ? `${overview.kpis.previousPeriod.bookingGrowthPct}%`
                  : 'N/A'}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Tickets Sold (Online / POS)</CardDescription>
                <CardTitle className="text-2xl">{overview.kpis.totalTicketsSold}</CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground text-xs">
                Online {overview.kpis.onlineTicketsSold} ({overview.kpis.onlineSharePct}%) · POS{' '}
                {overview.kpis.posTicketsSold} ({overview.kpis.posSharePct}%)
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Occupancy / Check-In Rate</CardDescription>
                <CardTitle className="text-2xl">{overview.kpis.averageOccupancyRatePct}%</CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground text-xs">
                Entry Check-In: {overview.kpis.checkInRatePct}% · Pay Success:{' '}
                {overview.kpis.paymentSuccessRatePct}%
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Refunds & Cash Variance</CardDescription>
                <CardTitle className="text-2xl">{overview.kpis.refundCount} refunds</CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground text-xs">
                Shifts w/ variance: {overview.kpis.cashVarianceCount} · Open shifts:{' '}
                {overview.kpis.activeShiftCount}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {overview.totalsByCurrency.length === 0 ? (
              <Card className="md:col-span-2">
                <CardContent className="text-muted-foreground py-8 text-center text-sm">
                  No settled bookings recorded between {overview.fromDate} and {overview.toDate} (
                  {overview.timezone}).
                </CardContent>
              </Card>
            ) : (
              overview.totalsByCurrency.map((curr) => (
                <Card key={curr.currency}>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between text-base">
                      <span>Financial Summary ({curr.currency})</span>
                      {curr.netRevenueGrowthPct !== null ? (
                        <Badge
                          variant={
                            Number(curr.netRevenueGrowthPct) >= 0 ? 'secondary' : 'destructive'
                          }
                        >
                          {Number(curr.netRevenueGrowthPct) >= 0 ? '+' : ''}
                          {curr.netRevenueGrowthPct}%
                        </Badge>
                      ) : null}
                    </CardTitle>
                    <CardDescription>
                      {overview.fromDate} to {overview.toDate} · Avg Ticket Order{' '}
                      {formatMoney(curr.averageOrderValue, curr.currency)}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                    <div>
                      <p className="text-muted-foreground">Gross Revenue</p>
                      <p className="text-sm font-bold">
                        {formatMoney(curr.grossRevenue, curr.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Settled Refunds</p>
                      <p className="text-sm font-semibold text-amber-400">
                        -{formatMoney(curr.settledRefundsAmount, curr.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Net Revenue</p>
                      <p className="text-sm font-bold text-emerald-400">
                        {formatMoney(curr.netRevenue, curr.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Online Revenue</p>
                      <p className="font-medium">
                        {formatMoney(curr.onlineRevenue, curr.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">POS Revenue</p>
                      <p className="font-medium">{formatMoney(curr.posRevenue, curr.currency)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Discounts / Tax</p>
                      <p className="font-medium">
                        {formatMoney(curr.discountTotal)} / {formatMoney(curr.taxTotal)}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      ) : null}

      {/* Revenue Tab */}
      {activeTab === 'revenue' && revenue ? (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Revenue Trend</CardTitle>
              <CardDescription>
                Authoritative settled gross and net revenue bucketed by {granularity} (
                {revenue.overview.timezone}).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {revenue.trend.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-sm">
                  No revenue activity found for this period.
                </p>
              ) : (
                <div className="space-y-2">
                  {revenue.trend.map((pt) => {
                    const widthPct =
                      maxTrendMinor > 0
                        ? Math.max(4, Math.round((Number(pt.grossRevenue) / maxTrendMinor) * 100))
                        : 0;
                    return (
                      <div key={`${pt.bucketDate}:${pt.currency}`} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="font-mono">
                            {pt.bucketDate} ({pt.currency})
                          </span>
                          <span>
                            Net: <strong>{formatMoney(pt.netRevenue, pt.currency)}</strong> ·{' '}
                            {pt.ticketsSold} tickets
                          </span>
                        </div>
                        <div className="bg-muted h-2.5 w-full overflow-hidden rounded-full">
                          <div
                            className="bg-primary h-full rounded-full"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Channel Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-border text-muted-foreground border-b">
                    <tr>
                      <th className="py-2 pr-3">Channel</th>
                      <th className="py-2 pr-3">Currency</th>
                      <th className="py-2 pr-3">Bookings</th>
                      <th className="py-2 pr-3">Tickets</th>
                      <th className="py-2 pr-3">Gross Revenue</th>
                      <th className="py-2 text-right">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-border divide-y">
                    {revenue.byChannel.map((ch) => (
                      <tr key={`${ch.channel}:${ch.currency}`}>
                        <td className="py-2 pr-3 font-medium">{ch.channel}</td>
                        <td className="py-2 pr-3">{ch.currency}</td>
                        <td className="py-2 pr-3">{ch.settledBookings}</td>
                        <td className="py-2 pr-3">{ch.ticketsSold}</td>
                        <td className="py-2 pr-3 font-medium tabular-nums">
                          {formatMoney(ch.grossRevenue, ch.currency)}
                        </td>
                        <td className="py-2 text-right">{ch.sharePct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Branches Tab (Super Admin Only) */}
      {activeTab === 'branches' && scope === 'admin' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Branch Performance Comparison</CardTitle>
            <CardDescription>
              Per-branch local currency revenue, occupancy, check-in attendance, and refund rate.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-border text-muted-foreground border-b">
                <tr>
                  <th className="py-2 pr-3">Branch</th>
                  <th className="py-2 pr-3">Currency</th>
                  <th className="py-2 pr-3">Gross</th>
                  <th className="py-2 pr-3">Refunds</th>
                  <th className="py-2 pr-3">Net</th>
                  <th className="py-2 pr-3">Tickets</th>
                  <th className="py-2 pr-3">Occupancy</th>
                  <th className="py-2 text-right">Check-In</th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {branchesList.map((b) => (
                  <tr key={b.branchId}>
                    <td className="py-2 pr-3 font-medium">
                      {b.branchCode} · {b.branchName}
                    </td>
                    <td className="py-2 pr-3">{b.currency}</td>
                    <td className="py-2 pr-3">{b.grossRevenue}</td>
                    <td className="py-2 pr-3">{b.refundsAmount}</td>
                    <td className="py-2 pr-3 font-semibold text-emerald-400">{b.netRevenue}</td>
                    <td className="py-2 pr-3">{b.ticketsSold}</td>
                    <td className="py-2 pr-3">{b.occupancyRatePct}%</td>
                    <td className="py-2 text-right">{b.checkInRatePct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : null}

      {/* Movies Tab */}
      {activeTab === 'movies' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Movie Performance</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {moviesList.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                No movie data in range.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-border text-muted-foreground border-b">
                  <tr>
                    <th className="py-2 pr-3">Movie</th>
                    <th className="py-2 pr-3">Currency</th>
                    <th className="py-2 pr-3">Showtimes</th>
                    <th className="py-2 pr-3">Tickets</th>
                    <th className="py-2 pr-3">Gross</th>
                    <th className="py-2 pr-3">Net</th>
                    <th className="py-2 pr-3">Occupancy</th>
                    <th className="py-2 text-right">Check-In</th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {moviesList.map((m) => (
                    <tr key={`${m.movieId ?? m.title}:${m.currency}`}>
                      <td className="py-2 pr-3 font-medium">{m.title}</td>
                      <td className="py-2 pr-3">{m.currency}</td>
                      <td className="py-2 pr-3">{m.showtimesCount}</td>
                      <td className="py-2 pr-3">{m.ticketsSold}</td>
                      <td className="py-2 pr-3">{formatMoney(m.grossRevenue, m.currency)}</td>
                      <td className="py-2 pr-3 font-semibold text-emerald-400">
                        {formatMoney(m.netRevenue, m.currency)}
                      </td>
                      <td className="py-2 pr-3">{m.occupancyRatePct}%</td>
                      <td className="py-2 text-right">{m.checkInRatePct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Showtimes Tab */}
      {activeTab === 'showtimes' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Showtime & Seat Occupancy</CardTitle>
            <CardDescription>
              Computed directly against each showtime’s pinned historical screen layout capacity.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {showtimesList.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                No showtimes in range.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-border text-muted-foreground border-b">
                  <tr>
                    <th className="py-2 pr-3">Local Schedule</th>
                    <th className="py-2 pr-3">Movie</th>
                    <th className="py-2 pr-3">Branch / Screen</th>
                    <th className="py-2 pr-3">Capacity</th>
                    <th className="py-2 pr-3">Sold</th>
                    <th className="py-2 pr-3">Held / Blocked</th>
                    <th className="py-2 pr-3">Occupancy</th>
                    <th className="py-2 text-right">Gross Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {showtimesList.map((s) => (
                    <tr key={s.showtimeId}>
                      <td className="py-2 pr-3 font-mono">
                        {s.localDate} {s.localStartTime}
                      </td>
                      <td className="py-2 pr-3 font-medium">{s.movieTitle}</td>
                      <td className="py-2 pr-3">
                        {s.branchName} · {s.screenName} (v{s.layoutVersionNumber})
                      </td>
                      <td className="py-2 pr-3">{s.sellableCapacity}</td>
                      <td className="py-2 pr-3">{s.soldSeats}</td>
                      <td className="py-2 pr-3">
                        {s.heldSeats} / {s.blockedSeats}
                      </td>
                      <td className="py-2 pr-3 font-semibold">{s.occupancyRatePct}%</td>
                      <td className="py-2 text-right">{formatMoney(s.grossRevenue, s.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Booking Funnel Tab */}
      {activeTab === 'bookings' && funnel ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Booking Lifecycle Funnel</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span>Initiated Bookings</span>
                <strong>{funnel.initiatedCount}</strong>
              </div>
              <div className="flex justify-between text-emerald-400">
                <span>Confirmed (Settled)</span>
                <strong>
                  {funnel.confirmedCount} ({funnel.conversionRatePct}%)
                </strong>
              </div>
              <div className="flex justify-between text-amber-400">
                <span>Pending / Expired</span>
                <strong>
                  {funnel.pendingCount} pending · {funnel.expiredCount} expired (
                  {funnel.expirationRatePct}%)
                </strong>
              </div>
              <div className="flex justify-between text-rose-400">
                <span>Cancelled / Failed</span>
                <strong>
                  {funnel.cancelledCount} cancelled ({funnel.cancellationRatePct}%) ·{' '}
                  {funnel.failedCount} failed
                </strong>
              </div>
              <div className="border-border mt-3 flex justify-between border-t pt-2">
                <span>Seat Holds Converted / Expired</span>
                <span>
                  {funnel.consumedHoldsCount} consumed / {funnel.expiredHoldsCount} expired
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Channel Conversion Split</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {funnel.byChannel.map((c) => (
                <div key={c.channel} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-semibold">{c.channel}</span>
                    <span>
                      {c.confirmedCount}/{c.initiatedCount} ({c.conversionRatePct}%)
                    </span>
                  </div>
                  <div className="bg-muted h-2 overflow-hidden rounded-full">
                    <div
                      className="bg-primary h-full rounded-full"
                      style={{ width: `${Math.min(100, Number(c.conversionRatePct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Payments Tab */}
      {activeTab === 'payments' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Payment Methods & Provider Performance</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {paymentsList.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                No payment attempts in range.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-border text-muted-foreground border-b">
                  <tr>
                    <th className="py-2 pr-3">Method</th>
                    <th className="py-2 pr-3">Provider</th>
                    <th className="py-2 pr-3">Currency</th>
                    <th className="py-2 pr-3">Attempts</th>
                    <th className="py-2 pr-3">Succeeded</th>
                    <th className="py-2 pr-3">Failed</th>
                    <th className="py-2 pr-3">Success %</th>
                    <th className="py-2 text-right">Paid Volume</th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {paymentsList.map((p) => (
                    <tr key={`${p.paymentMethod}:${p.provider}:${p.currency}`}>
                      <td className="py-2 pr-3 font-medium">{p.paymentMethod}</td>
                      <td className="py-2 pr-3">{p.provider}</td>
                      <td className="py-2 pr-3">{p.currency}</td>
                      <td className="py-2 pr-3">{p.attemptCount}</td>
                      <td className="py-2 pr-3 text-emerald-400">{p.succeededCount}</td>
                      <td className="py-2 pr-3 text-rose-400">{p.failedCount}</td>
                      <td className="py-2 pr-3">{p.successRatePct}%</td>
                      <td className="py-2 text-right font-semibold">
                        {formatMoney(p.grossPaidAmount, p.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Refunds Tab */}
      {activeTab === 'refunds' && refundsData ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {refundsData.byCurrency.map((rc) => (
              <Card key={rc.currency}>
                <CardHeader>
                  <CardTitle className="text-base">Refunds Summary ({rc.currency})</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    Settled: {rc.succeededCount} ({formatMoney(rc.succeededAmount, rc.currency)})
                  </div>
                  <div>
                    Pending: {rc.pendingCount} ({formatMoney(rc.pendingAmount, rc.currency)})
                  </div>
                  <div>
                    Full / Partial Bookings: {rc.fullRefundBookingsCount} /{' '}
                    {rc.partialRefundBookingsCount}
                  </div>
                  <div>Refund Rate vs Gross: {rc.refundRatePct}%</div>
                </CardContent>
              </Card>
            ))}
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Refunds</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {refundsData.recentRefunds.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-sm">
                  No refunds recorded in range.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-border text-muted-foreground border-b">
                    <tr>
                      <th className="py-2 pr-3">Booking</th>
                      <th className="py-2 pr-3">Branch</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Reason</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-border divide-y">
                    {refundsData.recentRefunds.map((rf) => (
                      <tr key={rf.refundId}>
                        <td className="py-2 pr-3 font-mono">{rf.bookingReference}</td>
                        <td className="py-2 pr-3">{rf.branchName}</td>
                        <td className="py-2 pr-3">{rf.status}</td>
                        <td className="py-2 pr-3">{rf.reason}</td>
                        <td className="py-2 text-right font-medium">
                          {formatMoney(rf.amount, rf.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Cashiers Tab */}
      {activeTab === 'cashiers' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Cashier Performance & Shift Reconciliation Variance
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {cashiersList.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                No cashier shifts in range.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-border text-muted-foreground border-b">
                  <tr>
                    <th className="py-2 pr-3">Cashier</th>
                    <th className="py-2 pr-3">Branch</th>
                    <th className="py-2 pr-3">Shifts</th>
                    <th className="py-2 pr-3">Txns</th>
                    <th className="py-2 pr-3">Gross Sales</th>
                    <th className="py-2 pr-3">Expected Cash</th>
                    <th className="py-2 pr-3">Actual Cash</th>
                    <th className="py-2 text-right">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {cashiersList.map((c) => (
                    <tr key={`${c.employeeId}:${c.branchId}:${c.currency}`}>
                      <td className="py-2 pr-3 font-medium">{c.employeeName}</td>
                      <td className="py-2 pr-3">{c.branchName}</td>
                      <td className="py-2 pr-3">{c.shiftsCount}</td>
                      <td className="py-2 pr-3">{c.transactionsCount}</td>
                      <td className="py-2 pr-3 font-semibold">
                        {formatMoney(c.grossSalesTotal, c.currency)}
                      </td>
                      <td className="py-2 pr-3">{formatMoney(c.expectedCashTotal, c.currency)}</td>
                      <td className="py-2 pr-3">{formatMoney(c.actualCashTotal, c.currency)}</td>
                      <td
                        className={cn(
                          'py-2 text-right font-mono font-semibold',
                          Number(c.varianceTotal) === 0 ? 'text-emerald-400' : 'text-amber-400',
                        )}
                      >
                        {formatMoney(c.varianceTotal, c.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Check-Ins Tab */}
      {activeTab === 'checkins' && checkinsData ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Eligible Issued Tickets</CardDescription>
                <CardTitle className="text-2xl">{checkinsData.issuedEligibleCount}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Checked In</CardDescription>
                <CardTitle className="text-2xl text-emerald-400">
                  {checkinsData.checkedInCount}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Check-In Attendance</CardDescription>
                <CardTitle className="text-2xl">{checkinsData.checkInRatePct}%</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Gate Scans (Valid / Rejected)</CardDescription>
                <CardTitle className="text-2xl">
                  {checkinsData.validScanCount} / {checkinsData.rejectedScanCount}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Check-In Attendance by Branch</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-border text-muted-foreground border-b">
                  <tr>
                    <th className="py-2 pr-3">Branch</th>
                    <th className="py-2 pr-3">Eligible</th>
                    <th className="py-2 pr-3">Checked In</th>
                    <th className="py-2 pr-3">Rate</th>
                    <th className="py-2 text-right">Rejected Scans</th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {checkinsData.byBranch.map((b) => (
                    <tr key={b.branchId}>
                      <td className="py-2 pr-3 font-medium">{b.branchName}</td>
                      <td className="py-2 pr-3">{b.eligibleCount}</td>
                      <td className="py-2 pr-3">{b.checkedInCount}</td>
                      <td className="py-2 pr-3">{b.checkInRatePct}%</td>
                      <td className="py-2 text-right">{b.rejectedScanCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Export Center Tab */}
      {activeTab === 'exports' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Exportable Business Intelligence Reports</CardTitle>
            <CardDescription>
              Generate audit-logged CSV (formula-safe), native XLSX workbooks, or formatted PDF
              executive reports.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {DATASET_LABELS.filter((d) => scope === 'admin' || d.value !== 'branches').map(
                (ds) => (
                  <button
                    key={ds.value}
                    type="button"
                    onClick={() => setExportDataset(ds.value)}
                    className={cn(
                      'border-border flex flex-col gap-1 rounded-xl border p-4 text-left transition-colors',
                      exportDataset === ds.value
                        ? 'border-primary bg-primary/10'
                        : 'hover:bg-accent/50',
                    )}
                  >
                    <span className="text-sm font-semibold">{ds.label}</span>
                    <span className="text-muted-foreground text-xs">{ds.description}</span>
                  </button>
                ),
              )}
            </div>

            <div className="border-border flex flex-wrap items-center gap-3 border-t pt-4">
              {(['csv', 'xlsx', 'pdf'] as const).map((fmt) => (
                <Button
                  key={fmt}
                  type="button"
                  variant={fmt === 'xlsx' ? 'default' : 'outline'}
                  size="sm"
                  disabled={exportingFormat !== null}
                  onClick={() => void triggerDownload(exportDataset, fmt)}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Export {exportDataset.toUpperCase()} as {fmt.toUpperCase()}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export function AnalyticsWorkspace(props: {
  scope: AnalyticsPortalScope;
  initialTab?: AnalyticsTabKey;
}) {
  return (
    <Suspense
      fallback={
        <Card>
          <CardContent className="text-muted-foreground py-8 text-center text-sm">
            Loading analytics workspace...
          </CardContent>
        </Card>
      }
    >
      <AnalyticsWorkspaceInner {...props} />
    </Suspense>
  );
}
