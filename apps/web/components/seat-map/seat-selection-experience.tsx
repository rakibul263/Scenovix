'use client';

import {
  type BookingPriceBreakdownDto,
  formatMoney,
  type RealtimeSeatUpdatePayloadDto,
  type SeatHoldGroupDto,
} from '@scenovix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Compass,
  Layers,
  MapPin,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo, useRef, useState } from 'react';

import { CustomerShell } from '@/components/customer/customer-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import {
  currentHoldQueryKey,
  seatMapQueryKey,
  useSeatMapRealtime,
} from '@/hooks/use-seat-map-realtime';
import { createBookingFromHold, quoteBookingPrice } from '@/lib/api/customer-bookings.api';
import {
  createCustomerSeatHold,
  extendCustomerSeatHold,
  getCurrentCustomerShowtimeHold,
  getPublicShowtimeSeatMap,
  releaseCustomerSeatHold,
} from '@/lib/api/customer-seats.api';
import { ApiClientError } from '@/lib/api-client';
import { isValidUuid } from '@/lib/navigation-security';
import { useAuth } from '@/providers/auth-provider';

import { findBestAvailableSeatBlock } from './best-seat-finder';
import { buildSeatLookupAndOrderedIds } from './seat-map-adapter';
import { SeatMapError, SeatMapLoading } from './seat-map-states';
import { SeatViewingPerspective } from './seat-viewing-perspective';
import { SelectedSeatSummary } from './selected-seat-summary';
import type { Theater3DViewMode } from './theater-3d-canvas';

function generateIdemKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function SeatSelectionExperience({ showtimeId }: { showtimeId: string }) {
  const validShowtimeId = isValidUuid(showtimeId);
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { accessToken, user } = useAuth();
  const { toast } = useToast();

  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [inspectedSeatId, setInspectedSeatId] = useState<string | null>(null);
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);
  const [holdExpiredBanner, setHoldExpiredBanner] = useState(false);
  const [promoBreakdown, setPromoBreakdown] = useState<BookingPriceBreakdownDto | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [threeDViewMode, setThreeDViewMode] = useState<Theater3DViewMode>('overview');
  const [serverTimeOffsetMs, setServerTimeOffsetMs] = useState(0);

  const holdIdemKeyRef = useRef<string>(generateIdemKey());
  const extendIdemKeyRef = useRef<string>(generateIdemKey());
  const bookingIdemKeyRef = useRef<string>(generateIdemKey());

  const seatMapQuery = useQuery({
    queryKey: seatMapQueryKey(showtimeId),
    enabled: validShowtimeId,
    queryFn: async ({ signal }) => {
      const data = await getPublicShowtimeSeatMap(showtimeId, signal);
      if (data.showtime.serverNow) {
        const serverMs = new Date(data.showtime.serverNow).getTime();
        if (Number.isFinite(serverMs)) {
          setServerTimeOffsetMs(serverMs - Date.now());
        }
      }
      return data;
    },
    retry: (count, err) => {
      const code = (err as { statusCode?: number })?.statusCode;
      if (code === 404 || code === 400) return false;
      return count < 1;
    },
  });

  const holdQuery = useQuery({
    queryKey: currentHoldQueryKey(showtimeId, user?.id),
    enabled: validShowtimeId && Boolean(accessToken && user),
    queryFn: ({ signal }) => getCurrentCustomerShowtimeHold(showtimeId, accessToken, signal),
    retry: 1,
  });

  const activeHold: SeatHoldGroupDto | null = holdQuery.data ?? null;

  const reconcileAll = useCallback(() => {
    void seatMapQuery.refetch();
    if (accessToken && user) {
      void holdQuery.refetch();
    }
  }, [accessToken, holdQuery, seatMapQuery, user]);

  const myHeldSeatIds = useMemo(
    () => new Set((activeHold?.status === 'ACTIVE' ? activeHold.seats : []).map((s) => s.seatId)),
    [activeHold],
  );

  const handleRealtimeSeatUpdate = useCallback(
    (payload: RealtimeSeatUpdatePayloadDto) => {
      if (payload.eventType === 'seat.hold.expired') {
        const hitMine = payload.seats.some((s) => myHeldSeatIds.has(s.seatId));
        if (hitMine) {
          setHoldExpiredBanner(true);
          setPromoBreakdown(null);
          setPromoError(null);
          queryClient.setQueryData(currentHoldQueryKey(showtimeId, user?.id), null);
        }
      }

      const conflictingLabels: string[] = [];
      const blockedForLocal = new Set<string>();
      for (const changed of payload.seats) {
        if (
          !myHeldSeatIds.has(changed.seatId) &&
          (changed.state === 'HELD' ||
            changed.state === 'SOLD' ||
            changed.state === 'BLOCKED' ||
            changed.state === 'UNAVAILABLE')
        ) {
          blockedForLocal.add(changed.seatId);
        }
      }

      if (blockedForLocal.size > 0) {
        setSelectedSeatIds((prev) => {
          const next = prev.filter((id) => !blockedForLocal.has(id));
          if (next.length !== prev.length) {
            for (const changed of payload.seats) {
              if (blockedForLocal.has(changed.seatId) && prev.includes(changed.seatId)) {
                conflictingLabels.push(changed.seatLabel);
              }
            }
          }
          return next;
        });

        if (conflictingLabels.length > 0) {
          setConflictBanner(
            `Seat(s) ${conflictingLabels.join(', ')} became unavailable while you were browsing and were removed from your selection.`,
          );
        }
      }
    },
    [myHeldSeatIds, queryClient, showtimeId, user?.id],
  );

  const realtime = useSeatMapRealtime({
    showtimeId,
    accessToken,
    initialInventoryVersion: seatMapQuery.data?.showtime.inventoryVersion ?? 0,
    onReconcile: reconcileAll,
    onSeatUpdate: handleRealtimeSeatUpdate,
  });

  const maxSeatsPerBooking = seatMapQuery.data?.showtime.maxSeatsPerBooking ?? 10;
  const holdDurationSeconds = seatMapQuery.data?.showtime.holdDurationSeconds ?? 300;
  const maxHoldExtensions = seatMapQuery.data?.showtime.maxHoldExtensions ?? 2;

  const selectedSeatIdSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  const adapted = useMemo(() => {
    if (!seatMapQuery.data) return null;
    return buildSeatLookupAndOrderedIds(seatMapQuery.data, {
      selectedSeatIds: selectedSeatIdSet,
      myHeldSeatIds,
    });
  }, [myHeldSeatIds, seatMapQuery.data, selectedSeatIdSet]);

  const selectedSeatsList = useMemo(() => {
    if (!adapted) return [];
    return selectedSeatIds
      .map((id) => adapted.seatById.get(id)?.seat)
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [adapted, selectedSeatIds]);

  const inspectedGeometry = useMemo(() => {
    if (!adapted) return null;
    if (inspectedSeatId && adapted.seatById.has(inspectedSeatId)) {
      return adapted.seatById.get(inspectedSeatId)!.geometry;
    }
    if (selectedSeatIds.length > 0) {
      const lastSelected = selectedSeatIds[selectedSeatIds.length - 1]!;
      return adapted.seatById.get(lastSelected)?.geometry ?? null;
    }
    if (activeHold && activeHold.seats.length > 0) {
      const firstHeld = activeHold.seats[0]!.seatId;
      return adapted.seatById.get(firstHeld)?.geometry ?? null;
    }
    return null;
  }, [activeHold, adapted, inspectedSeatId, selectedSeatIds]);

  const createHoldMutation = useMutation({
    mutationFn: (seatIds: string[]) =>
      createCustomerSeatHold({
        showtimeId,
        seatIds,
        accessToken,
        idempotencyKey: holdIdemKeyRef.current,
      }),
    onSuccess: (hold) => {
      holdIdemKeyRef.current = generateIdemKey();
      extendIdemKeyRef.current = generateIdemKey();
      bookingIdemKeyRef.current = generateIdemKey();
      setPromoBreakdown(null);
      setPromoError(null);
      setHoldExpiredBanner(false);
      setConflictBanner(null);
      setSelectedSeatIds([]);
      queryClient.setQueryData(currentHoldQueryKey(showtimeId, user?.id), hold);
      void seatMapQuery.refetch();
      toast({
        variant: 'success',
        title: 'Seats temporarily reserved',
        description: `Held ${hold.seats.length} seat(s). Complete your next steps before the countdown ends.`,
      });
    },
    onError: (err) => {
      holdIdemKeyRef.current = generateIdemKey();
      const message =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to hold the selected seats. Availability may have changed.';
      setConflictBanner(message);
      void seatMapQuery.refetch();
      void holdQuery.refetch();
      toast({
        variant: 'error',
        title: 'Hold unsuccessful',
        description: message,
      });
    },
  });

  const extendHoldMutation = useMutation({
    mutationFn: (holdGroupId: string) =>
      extendCustomerSeatHold({
        holdId: holdGroupId,
        accessToken,
        idempotencyKey: extendIdemKeyRef.current,
      }),
    onSuccess: (hold) => {
      extendIdemKeyRef.current = generateIdemKey();
      queryClient.setQueryData(currentHoldQueryKey(showtimeId, user?.id), hold);
      void seatMapQuery.refetch();
      toast({
        variant: 'success',
        title: 'Hold extended',
        description: 'Your temporary reservation timer has been extended.',
      });
    },
    onError: (err) => {
      extendIdemKeyRef.current = generateIdemKey();
      const message =
        err instanceof ApiClientError ? err.message : 'Unable to extend your temporary hold.';
      toast({
        variant: 'error',
        title: 'Could not extend hold',
        description: message,
      });
      void holdQuery.refetch();
    },
  });

  const releaseHoldMutation = useMutation({
    mutationFn: (holdGroupId: string) =>
      releaseCustomerSeatHold({
        holdId: holdGroupId,
        accessToken,
        idempotencyKey: generateIdemKey(),
      }),
    onSuccess: () => {
      setPromoBreakdown(null);
      setPromoError(null);
      bookingIdemKeyRef.current = generateIdemKey();
      setHoldExpiredBanner(false);
      queryClient.setQueryData(currentHoldQueryKey(showtimeId, user?.id), null);
      void seatMapQuery.refetch();
      toast({
        variant: 'success',
        title: 'Hold released',
        description: 'Your held seats have been returned to available inventory.',
      });
    },
    onError: (err) => {
      const message =
        err instanceof ApiClientError ? err.message : 'Unable to release your seat hold.';
      toast({
        variant: 'error',
        title: 'Release failed',
        description: message,
      });
      void holdQuery.refetch();
      void seatMapQuery.refetch();
    },
  });

  const applyPromoMutation = useMutation({
    mutationFn: ({ holdGroupId, promoCode }: { holdGroupId: string; promoCode: string }) =>
      quoteBookingPrice({
        holdGroupId,
        showtimeId,
        promoCode,
        accessToken,
      }),
    onSuccess: (quote) => {
      bookingIdemKeyRef.current = generateIdemKey();
      setPromoError(null);
      setPromoBreakdown(quote.breakdown);
    },
    onError: (err) => {
      setPromoBreakdown(null);
      setPromoError(err instanceof ApiClientError ? err.message : 'Unable to validate promo code.');
    },
  });

  const createBookingMutation = useMutation({
    mutationFn: ({ holdGroupId, promoCode }: { holdGroupId: string; promoCode?: string }) =>
      createBookingFromHold({
        holdGroupId,
        showtimeId,
        promoCode,
        accessToken,
        idempotencyKey: bookingIdemKeyRef.current,
      }),
    onSuccess: (booking) => {
      queryClient.setQueryData(currentHoldQueryKey(showtimeId, user?.id), null);
      queryClient.setQueryData(['customer', 'booking-detail', booking.id], booking);
      router.push(`/checkout/${booking.id}`);
    },
    onError: (err) => {
      const message =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to convert your temporary hold into a checkout booking.';
      setConflictBanner(message);
      void holdQuery.refetch();
      void seatMapQuery.refetch();
      toast({
        variant: 'error',
        title: 'Checkout creation failed',
        description: message,
      });
    },
  });

  const handleSelectAndPreviewSeat3D = useCallback(
    (seatId: string) => {
      setConflictBanner(null);
      setInspectedSeatId(seatId);
      setThreeDViewMode('pov');

      if (!adapted) return;
      const entry = adapted.seatById.get(seatId);
      if (!entry) return;

      if (activeHold && !holdExpiredBanner) {
        return;
      }

      if (!entry.selectable) {
        return;
      }

      setSelectedSeatIds((prev) => {
        if (prev.includes(seatId)) {
          return prev;
        }
        if (prev.length >= maxSeatsPerBooking) {
          setConflictBanner(`You can select up to ${maxSeatsPerBooking} seats per booking.`);
          return prev;
        }
        holdIdemKeyRef.current = generateIdemKey();
        return [...prev, seatId];
      });
    },
    [activeHold, adapted, holdExpiredBanner, maxSeatsPerBooking],
  );

  const handleToggleSeat = useCallback(
    (seatId: string) => {
      setConflictBanner(null);
      setInspectedSeatId(seatId);
      if (activeHold && !holdExpiredBanner) {
        toast({
          variant: 'default',
          title: 'Active hold in place',
          description: 'Release your current hold if you wish to pick different seats.',
        });
        return;
      }
      if (!adapted) return;
      const entry = adapted.seatById.get(seatId);
      if (!entry || !entry.selectable) {
        return;
      }

      setSelectedSeatIds((prev) => {
        if (prev.includes(seatId)) {
          holdIdemKeyRef.current = generateIdemKey();
          return prev.filter((id) => id !== seatId);
        }
        if (prev.length >= maxSeatsPerBooking) {
          setConflictBanner(`You can select up to ${maxSeatsPerBooking} seats per booking.`);
          return prev;
        }
        holdIdemKeyRef.current = generateIdemKey();
        setThreeDViewMode('pov');
        return [...prev, seatId];
      });
    },
    [activeHold, adapted, holdExpiredBanner, maxSeatsPerBooking, toast],
  );

  const handleHoldExpired = useCallback(() => {
    setHoldExpiredBanner(true);
    setPromoBreakdown(null);
    setPromoError(null);
    queryClient.setQueryData(currentHoldQueryKey(showtimeId, user?.id), null);
    void seatMapQuery.refetch();
    void holdQuery.refetch();
  }, [holdQuery, queryClient, seatMapQuery, showtimeId, user?.id]);

  if (!validShowtimeId) {
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
          <SeatMapError
            title="Invalid Showtime Link"
            message="The requested showtime identifier is malformed. Please return to the movie catalogue and choose a valid screening."
          />
        </main>
      </CustomerShell>
    );
  }

  if (seatMapQuery.isLoading) {
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
          <SeatMapLoading />
        </main>
      </CustomerShell>
    );
  }

  if (seatMapQuery.isError || !seatMapQuery.data || !adapted) {
    const statusCode = (seatMapQuery.error as { statusCode?: number } | null)?.statusCode;
    const unavailable = statusCode === 404 || statusCode === 400 || !seatMapQuery.isError;
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
          <SeatMapError
            title={unavailable ? 'Showtime Not Available' : 'Unable to Load Seat Map'}
            message={
              unavailable
                ? 'This showtime does not exist, has already started, was cancelled, or is no longer published.'
                : 'There was a network issue loading live seat inventory. Please try again.'
            }
            retryable={!unavailable}
            onRetry={() => void seatMapQuery.refetch()}
          />
        </main>
      </CustomerShell>
    );
  }

  const map = seatMapQuery.data;
  const movieSlugParam = searchParams.get('movie') || map.showtime.movieSlug;
  const backHref = `/movies/${encodeURIComponent(movieSlugParam)}?branch=${encodeURIComponent(map.showtime.branchId)}&date=${encodeURIComponent(map.showtime.localDate)}#showtimes`;

  const hasActiveUnexpiredHold = Boolean(activeHold && !holdExpiredBanner);

  const summaryPanel = (
    <div className="space-y-4">
      <SelectedSeatSummary
        selectedSeats={selectedSeatsList}
        activeHold={activeHold}
        maxSeatsPerBooking={maxSeatsPerBooking}
        holdDurationSeconds={holdDurationSeconds}
        maxHoldExtensions={maxHoldExtensions}
        serverTimeOffsetMs={serverTimeOffsetMs}
        isHoldExpired={holdExpiredBanner}
        isCreatingHold={createHoldMutation.isPending}
        isExtendingHold={extendHoldMutation.isPending}
        isReleasingHold={releaseHoldMutation.isPending}
        isCreatingBooking={createBookingMutation.isPending}
        isApplyingPromo={applyPromoMutation.isPending}
        promoBreakdown={promoBreakdown}
        promoError={promoError}
        onApplyPromoCode={(code) => {
          if (activeHold) {
            applyPromoMutation.mutate({ holdGroupId: activeHold.holdGroupId, promoCode: code });
          }
        }}
        onClearPromoCode={() => {
          bookingIdemKeyRef.current = generateIdemKey();
          setPromoBreakdown(null);
          setPromoError(null);
        }}
        onRemoveLocalSeat={(id) => {
          holdIdemKeyRef.current = generateIdemKey();
          setSelectedSeatIds((prev) => prev.filter((item) => item !== id));
        }}
        onClearLocalSelection={() => {
          holdIdemKeyRef.current = generateIdemKey();
          setSelectedSeatIds([]);
        }}
        onCreateHold={() => {
          if (selectedSeatIds.length > 0) {
            createHoldMutation.mutate(selectedSeatIds);
          }
        }}
        onExtendHold={() => {
          if (activeHold) {
            extendHoldMutation.mutate(activeHold.holdGroupId);
          }
        }}
        onReleaseHold={() => {
          if (activeHold) {
            releaseHoldMutation.mutate(activeHold.holdGroupId);
          }
        }}
        onHoldExpired={handleHoldExpired}
        onContinueToCheckoutPreview={(promoCode) => {
          if (activeHold) {
            createBookingMutation.mutate({
              holdGroupId: activeHold.holdGroupId,
              promoCode: promoBreakdown?.appliedDiscount?.code ?? promoCode,
            });
          }
        }}
      />
    </div>
  );

  return (
    <CustomerShell>
      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 pt-6 pb-32 sm:px-6 lg:pb-12">
        {/* Top Context Header */}
        <div className="border-border/80 flex flex-col gap-4 border-b pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="ghost" size="xs" asChild>
                <Link href={backHref}>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  All Showtimes
                </Link>
              </Button>
              <Badge variant="outline" className="font-mono text-[10px]">
                {map.showtime.screenType.replace(/_/g, ' ')}
              </Badge>
              <Badge variant="secondary" className="gap-1 font-mono text-[10px]">
                <Layers className="h-3 w-3" aria-hidden="true" />
                Layout v{map.showtime.layoutVersionNumber}
              </Badge>
            </div>

            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {map.showtime.movieTitle}
            </h1>

            <div className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="text-primary h-3.5 w-3.5" aria-hidden="true" />
                {map.showtime.branchName} · {map.showtime.cinemaName} ({map.showtime.screenName})
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono">
                <CalendarClock className="text-primary h-3.5 w-3.5" aria-hidden="true" />
                {map.showtime.localDate} · {map.showtime.localStartTime} –{' '}
                {map.showtime.localEndTime} ({map.showtime.branchTimezone})
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={realtime.status === 'connected' ? 'secondary' : 'outline'}
              className="gap-1.5 text-xs"
            >
              {realtime.status === 'connected' ? (
                <Wifi className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              )}
              <span>
                {realtime.status === 'connected'
                  ? 'Live updates connected'
                  : realtime.status === 'reconnecting'
                    ? 'Reconnecting live sync...'
                    : 'Live sync standby'}
              </span>
            </Badge>

            <Badge variant="outline" className="font-mono text-xs">
              {map.summary.availableSeats} / {map.summary.totalSeats} available
            </Badge>

            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={seatMapQuery.isFetching}
              onClick={reconcileAll}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${seatMapQuery.isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
          </div>
        </div>

        {/* Conflict / Hold Expired Alerts */}
        {conflictBanner ? (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-amber-500/45 bg-amber-950/35 px-4 py-3 text-sm text-amber-100"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span>{conflictBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setConflictBanner(null)}
              className="text-xs underline underline-offset-2"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {holdExpiredBanner ? (
          <div
            role="alert"
            className="border-destructive/50 bg-destructive/15 text-destructive-foreground flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="text-destructive mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Your temporary seat reservation has expired. Live availability has been refreshed so
                you can select available seats again.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setHoldExpiredBanner(false)}
              className="text-xs underline underline-offset-2"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* Main 2-Column Layout: Pure Interactive 3D Theater Stage Left, Clean Checkout Summary Right */}
        <div
          className="grid gap-6 lg:grid-cols-[1fr_340px]"
          onKeyDown={(e) => {
            if (e.key === 'Escape' && threeDViewMode !== 'overview') {
              setThreeDViewMode('overview');
            }
          }}
        >
          <div className="min-w-0 space-y-3">
            {!hasActiveUnexpiredHold && threeDViewMode === 'overview' && (
              <div className="bg-card/80 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] px-3.5 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 text-zinc-300">
                    <Compass className="text-primary h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="font-medium">Quick pick best seats</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[1, 2, 3, 4]
                      .filter((cnt) => cnt <= maxSeatsPerBooking)
                      .map((cnt) => (
                        <Button
                          key={cnt}
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            const match = findBestAvailableSeatBlock(map, cnt);
                            if (!match) {
                              toast({
                                variant: 'error',
                                title: 'No contiguous seats found',
                                description: `Could not find ${cnt} adjacent available seats in one row.`,
                              });
                              return;
                            }
                            holdIdemKeyRef.current = generateIdemKey();
                            setConflictBanner(null);
                            setHoldExpiredBanner(false);
                            setSelectedSeatIds(match.seatIds);
                            const midSeatId =
                              match.seatIds[Math.floor(match.seatIds.length / 2)] ?? null;
                            setInspectedSeatId(midSeatId);
                            if (midSeatId) setThreeDViewMode('pov');
                          }}
                        >
                          {cnt} {cnt === 1 ? 'Seat' : 'Seats'}
                        </Button>
                      ))}
                  </div>
                </div>
                <span className="text-muted-foreground hidden text-[11px] sm:inline">
                  Or click any seat directly in the 3D hall below
                </span>
              </div>
            )}

            <SeatViewingPerspective
              seat={inspectedGeometry}
              screen={adapted.screenGeometry}
              sections={map.sections}
              selectedSeatIds={selectedSeatIdSet}
              myHeldSeatIds={myHeldSeatIds}
              movieTitle={map.showtime.movieTitle}
              movieBannerUrl={map.showtime.movieBannerUrl ?? map.showtime.moviePosterUrl}
              controlledViewMode={threeDViewMode}
              onChangeViewMode={setThreeDViewMode}
              onSelectSeatFrom3D={handleSelectAndPreviewSeat3D}
              onDeselectSeatFrom3D={(seatId) => {
                holdIdemKeyRef.current = generateIdemKey();
                setSelectedSeatIds((prev) => prev.filter((id) => id !== seatId));
              }}
            />

            {/* Screen-reader & keyboard-accessible seat index (zero visual footprint so screen stays pure 3D) */}
            <div className="sr-only" aria-label="Accessible cinema seat list">
              {adapted.orderedSeatIds.map((seatId) => {
                const entry = adapted.seatById.get(seatId);
                if (!entry) return null;
                const { seat: s, visualState, selectable } = entry;
                return (
                  <button
                    key={s.seatId}
                    type="button"
                    aria-pressed={visualState === 'SELECTED'}
                    aria-disabled={!selectable && visualState !== 'HELD_BY_CURRENT_CUSTOMER'}
                    aria-label={`Seat ${s.seatLabel}, Section ${s.sectionName}, Row ${s.rowLabel}, ${s.categoryName}, ${formatMoney(s.price, s.currency)}, ${visualState}`}
                    onClick={() => handleToggleSeat(s.seatId)}
                    onFocus={() => setInspectedSeatId(s.seatId)}
                  >
                    {s.seatLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <aside aria-label="Selection summary and checkout" className="hidden lg:block">
            {summaryPanel}
          </aside>
        </div>
      </main>

      {/* Mobile Sticky Bottom Summary Bar + Expandable Drawer */}
      <div className="border-border/90 bg-background/95 fixed inset-x-0 bottom-0 z-30 border-t px-4 py-3 backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div className="min-w-0">
            {hasActiveUnexpiredHold ? (
              <>
                <p className="text-xs font-semibold text-emerald-300">
                  {activeHold!.seats.length} {activeHold!.seats.length === 1 ? 'seat' : 'seats'}{' '}
                  held
                </p>
                <p className="text-muted-foreground font-mono text-xs">
                  {formatMoney(activeHold!.totalAmount, activeHold!.currency)} · Review timer &amp;
                  view
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-semibold">
                  {selectedSeatsList.length} / {maxSeatsPerBooking} selected
                </p>
                <p className="text-muted-foreground truncate text-[11px]">
                  {selectedSeatsList.length === 0
                    ? 'Tap seats to select'
                    : selectedSeatsList.map((s) => s.seatLabel).join(', ')}
                </p>
              </>
            )}
          </div>

          <Button type="button" size="sm" onClick={() => setMobileDrawerOpen(true)}>
            {hasActiveUnexpiredHold
              ? 'Manage Hold'
              : selectedSeatsList.length > 0
                ? 'Review & Hold'
                : 'Summary & POV'}
          </Button>
        </div>
      </div>

      <Dialog open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
        <DialogContent className="max-h-[88vh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Seat Summary &amp; Viewing Preview</DialogTitle>
            <DialogDescription>
              Review selected seats, hold timer, or preview your seat&apos;s screen angle.
            </DialogDescription>
          </DialogHeader>
          {summaryPanel}
        </DialogContent>
      </Dialog>
    </CustomerShell>
  );
}
