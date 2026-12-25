'use client';

import { formatMoney, type ShowtimeStatusValue } from '@scenovix/shared';
import { ArrowLeft, CalendarDays, Clock, Edit3, Layers } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { AdminShell } from '@/components/admin/admin-shell';
import { ShowtimeStatusBadge } from '@/components/admin/movies/movie-status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { useAdminShowtime, useUpdateShowtimeStatus } from '@/hooks/use-movies-showtimes';

export default function AdminShowtimeDetailsPage() {
  const params = useParams<{ showtimeId: string }>();
  const { toast } = useToast();
  const query = useAdminShowtime(params.showtimeId);
  const statusMutation = useUpdateShowtimeStatus(params.showtimeId);

  const showtime = query.data;

  const handleStatusChange = async (status: ShowtimeStatusValue) => {
    try {
      await statusMutation.mutateAsync({
        status,
        cancellationReason:
          status === 'CANCELLED' ? 'Cancelled by Super Admin control panel' : undefined,
      });
      toast({
        variant: 'success',
        title: `Showtime ${status.toLowerCase()}`,
        description: `Updated status cleanly.`,
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Status transition failed',
        description: error instanceof Error ? error.message : 'Unable to update showtime.',
      });
    }
  };

  return (
    <AdminShell
      title={showtime ? `${showtime.movieTitle} · Showtime` : 'Showtime Details'}
      subtitle={
        showtime
          ? `${showtime.branchName} · ${showtime.cinemaName} · ${showtime.screenName}`
          : 'Loading showtime...'
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/admin/showtimes">
              <ArrowLeft className="h-4 w-4" />
              All Showtimes
            </Link>
          </Button>
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/admin/showtimes/calendar">
              <CalendarDays className="h-4 w-4" />
              Calendar
            </Link>
          </Button>
          {showtime && showtime.status !== 'CANCELLED' && showtime.status !== 'COMPLETED' ? (
            <Button type="button" size="sm" asChild>
              <Link href={`/admin/showtimes/${showtime.id}/edit`}>
                <Edit3 className="h-4 w-4" />
                Edit Schedule
              </Link>
            </Button>
          ) : null}
        </div>
      }
    >
      {query.isLoading || !showtime ? (
        <Card>
          <CardContent className="text-muted-foreground py-12 text-center text-sm">
            {query.isLoading ? 'Loading showtime...' : 'Showtime not found.'}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-xl">{showtime.movieTitle}</CardTitle>
                  <ShowtimeStatusBadge status={showtime.status} />
                </div>
                <CardDescription>
                  {showtime.branchName} ({showtime.branchCode}) · {showtime.cinemaName} ·{' '}
                  {showtime.screenName} ({showtime.screenType})
                </CardDescription>
              </div>

              {showtime.allowedStatusTransitions.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {showtime.allowedStatusTransitions.map((next) => (
                    <Button
                      key={next}
                      type="button"
                      size="xs"
                      variant={next === 'CANCELLED' ? 'destructive' : 'outline'}
                      disabled={statusMutation.isPending}
                      onClick={() => void handleStatusChange(next)}
                    >
                      Mark {next}
                    </Button>
                  ))}
                </div>
              ) : null}
            </CardHeader>

            <CardContent className="grid gap-4 md:grid-cols-3">
              <div className="bg-background/60 rounded-xl border p-4 text-xs">
                <p className="text-muted-foreground flex items-center gap-1.5">
                  <Clock className="text-primary h-3.5 w-3.5" />
                  Schedule ({showtime.branchTimezone})
                </p>
                <p className="mt-1 font-mono text-sm font-semibold">
                  {showtime.localDate} · {showtime.localStartTime} – {showtime.localEndTime}
                </p>
                <p className="text-muted-foreground mt-1">
                  Turnaround buffer ends at {showtime.localTurnaroundEndsTime} (+
                  {showtime.turnaroundMinutes} min)
                </p>
                <p className="text-muted-foreground mt-1 font-mono text-[11px]">
                  UTC: {showtime.startTime}
                </p>
              </div>

              <div className="bg-background/60 rounded-xl border p-4 text-xs">
                <p className="text-muted-foreground flex items-center gap-1.5">
                  <Layers className="text-primary h-3.5 w-3.5" />
                  Immutable Layout Version
                </p>
                <p className="mt-1 text-sm font-semibold">
                  Version v{showtime.layoutVersionNumber} · {showtime.layoutVersionName}
                </p>
                <p className="text-muted-foreground mt-1">
                  {showtime.layoutTotalCapacity} active seats captured for Phase 7 inventory
                </p>
                <Link
                  href={`/admin/screens/${showtime.screenId}/layout-preview`}
                  className="text-primary mt-2 inline-block text-xs hover:underline"
                >
                  Open Screen Layout Preview →
                </Link>
              </div>

              <div className="bg-background/60 rounded-xl border p-4 text-xs">
                <p className="text-muted-foreground">Pricing Foundation</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
                  {showtime.basePrice
                    ? formatMoney(showtime.basePrice, showtime.pricingCurrency)
                    : 'No Base Override'}
                </p>
                <p className="text-muted-foreground mt-1">
                  Preset: {showtime.pricingPresetName || 'Standard branch pricing'}
                </p>
                {showtime.cancellationReason ? (
                  <p className="mt-2 text-rose-300">
                    Cancellation Note: {showtime.cancellationReason}
                  </p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Showtime Seat Category Pricing Rules ({showtime.pricing.rules.length})
              </CardTitle>
              <CardDescription>
                Decimal pricing rules persisted in `ticket_pricing_rules` for Phase 7–8 booking
                flows.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {showtime.pricing.rules.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  No showtime-specific seat category overrides configured.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-3">
                  {showtime.pricing.rules.map((rule) => (
                    <div key={rule.id} className="bg-background/60 rounded-lg border p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{rule.seatCategoryName}</span>
                        <Badge variant="outline">{rule.dayType}</Badge>
                      </div>
                      <p className="mt-1 font-mono text-sm font-semibold">
                        {formatMoney(rule.basePrice, rule.currency)} (adj{' '}
                        {formatMoney(rule.categoryAdjustment, rule.currency)})
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </AdminShell>
  );
}
