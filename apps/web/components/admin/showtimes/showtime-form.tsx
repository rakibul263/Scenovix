'use client';

import type { AdminShowtimeDetailDto, PricingDayTypeValue } from '@scenovix/shared';
import { CalendarPlus, CheckCircle2, Layers, Save, ShieldAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useAdminBranches } from '@/hooks/use-admin';
import { useAdminCinemas, useAdminScreens, useSeatCategories } from '@/hooks/use-cinema-layouts';
import {
  useAdminMovies,
  useCreateShowtime,
  useShowtimeAvailability,
  useUpdateShowtime,
} from '@/hooks/use-movies-showtimes';

import { ScreenAvailabilityIndicator } from './screen-availability-indicator';

export function ShowtimeForm({
  initialShowtime,
  defaultMovieId,
}: {
  initialShowtime?: AdminShowtimeDetailDto;
  defaultMovieId?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const isEditing = Boolean(initialShowtime);

  const [movieId, setMovieId] = useState(initialShowtime?.movieId ?? defaultMovieId ?? '');
  const [branchId, setBranchId] = useState(initialShowtime?.branchId ?? '');
  const [cinemaId, setCinemaId] = useState(initialShowtime?.cinemaId ?? '');
  const [screenId, setScreenId] = useState(initialShowtime?.screenId ?? '');
  const [localDate, setLocalDate] = useState(
    () =>
      initialShowtime?.localDate ?? new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
  );
  const [localStartTime, setLocalStartTime] = useState(initialShowtime?.localStartTime ?? '18:00');
  const [turnaroundMinutes, setTurnaroundMinutes] = useState<string>(
    initialShowtime ? String(initialShowtime.turnaroundMinutes) : '',
  );
  const [language, setLanguage] = useState(initialShowtime?.language ?? 'English');
  const [subtitleLanguage, setSubtitleLanguage] = useState(initialShowtime?.subtitleLanguage ?? '');
  const [basePrice, setBasePrice] = useState(initialShowtime?.basePrice ?? '');
  const [pricingPresetName, setPricingPresetName] = useState(
    initialShowtime?.pricingPresetName ?? '',
  );
  const [status, setStatus] = useState<'DRAFT' | 'SCHEDULED' | 'PUBLISHED'>('PUBLISHED');
  const [notes, setNotes] = useState(initialShowtime?.notes ?? '');

  const [categoryPrices, setCategoryPrices] = useState<
    Record<string, { basePrice: string; categoryAdjustment: string; dayType: PricingDayTypeValue }>
  >(() => {
    const initial: Record<
      string,
      { basePrice: string; categoryAdjustment: string; dayType: PricingDayTypeValue }
    > = {};
    for (const rule of initialShowtime?.pricing.rules ?? []) {
      initial[rule.seatCategoryId] = {
        basePrice: rule.basePrice,
        categoryAdjustment: rule.categoryAdjustment,
        dayType: rule.dayType,
      };
    }
    return initial;
  });

  const moviesQuery = useAdminMovies({ limit: 100 });
  const branchesQuery = useAdminBranches({ limit: 100, status: 'ACTIVE' });
  const cinemasQuery = useAdminCinemas({
    limit: 100,
    branchId: branchId || undefined,
    status: 'ACTIVE',
  });
  const screensQuery = useAdminScreens({
    limit: 100,
    branchId: branchId || undefined,
    cinemaId: cinemaId || undefined,
    status: 'ACTIVE',
  });
  const seatCategoriesQuery = useSeatCategories(false);

  const selectedMovie = useMemo(
    () => (moviesQuery.data?.items ?? []).find((m) => m.id === movieId),
    [moviesQuery.data?.items, movieId],
  );
  const selectedScreen = useMemo(
    () => (screensQuery.data?.items ?? []).find((s) => s.id === screenId),
    [screensQuery.data?.items, screenId],
  );

  const parsedTurnaround =
    turnaroundMinutes.trim() !== ''
      ? Number(turnaroundMinutes)
      : selectedScreen?.defaultTurnaroundMinutes;

  const availabilityQuery = useShowtimeAvailability({
    movieId: movieId || undefined,
    branchId: branchId || undefined,
    screenId: screenId || undefined,
    localDate: localDate || undefined,
    localStartTime: localStartTime || undefined,
    turnaroundMinutes:
      parsedTurnaround !== undefined && Number.isFinite(parsedTurnaround)
        ? parsedTurnaround
        : undefined,
    excludeShowtimeId: initialShowtime?.id,
  });

  const createMutation = useCreateShowtime();
  const updateMutation = useUpdateShowtime(initialShowtime?.id ?? '');

  const handleMovieChange = (nextMovieId: string) => {
    setMovieId(nextMovieId);
    const nextMovie = (moviesQuery.data?.items ?? []).find((m) => m.id === nextMovieId);
    if (nextMovie) {
      setLanguage(nextMovie.language);
    }
  };

  const handleBranchChange = (nextBranchId: string) => {
    setBranchId(nextBranchId);
    setCinemaId('');
    setScreenId('');
  };

  const handleCinemaChange = (nextCinemaId: string) => {
    setCinemaId(nextCinemaId);
    setScreenId('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const categoryOverrides = Object.entries(categoryPrices)
      .filter(([, cfg]) => cfg.basePrice.trim() !== '')
      .map(([seatCategoryId, cfg]) => ({
        seatCategoryId,
        basePrice: cfg.basePrice.trim(),
        categoryAdjustment: cfg.categoryAdjustment.trim() || '0.00',
        dayType: cfg.dayType,
      }));

    try {
      if (isEditing && initialShowtime) {
        await updateMutation.mutateAsync({
          localDate,
          localStartTime,
          turnaroundMinutes:
            turnaroundMinutes.trim() !== '' ? Number(turnaroundMinutes) : undefined,
          language,
          subtitleLanguage,
          basePrice: basePrice.trim() || undefined,
          pricingPresetName: pricingPresetName.trim() || undefined,
          categoryOverrides,
          notes: notes.trim() || undefined,
        });
        toast({
          variant: 'success',
          title: 'Showtime updated',
          description: 'Schedule, buffer validation, and pricing foundation saved.',
        });
        router.push(`/admin/showtimes/${initialShowtime.id}`);
      } else {
        const created = await createMutation.mutateAsync({
          movieId,
          branchId,
          screenId,
          localDate,
          localStartTime,
          turnaroundMinutes:
            turnaroundMinutes.trim() !== '' ? Number(turnaroundMinutes) : undefined,
          language,
          subtitleLanguage,
          basePrice: basePrice.trim() || undefined,
          pricingPresetName: pricingPresetName.trim() || undefined,
          categoryOverrides,
          status,
          notes: notes.trim() || undefined,
        });
        toast({
          variant: 'success',
          title: 'Showtime scheduled',
          description: `${created.movieTitle} scheduled on ${created.screenName} (${created.localStartTime}–${created.localEndTime}).`,
        });
        router.push(`/admin/showtimes/${created.id}`);
      }
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Scheduling failed',
        description: error instanceof Error ? error.message : 'Unable to save showtime.',
      });
    }
  };

  const availability = availabilityQuery.data;

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarPlus className="text-primary h-4 w-4" />
            {isEditing ? 'Reschedule & Update Showtime' : 'Guided 10-Step Showtime Scheduler'}
          </CardTitle>
          <CardDescription>
            Follow the guided selection flow: Movie → Branch → Cinema → Screen → Date → Start Time →
            Calculated End/Buffer → Published Seat Layout Snapshot → Pricing Foundation → Confirm.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="st-movie">1. Select Movie</Label>
              <select
                id="st-movie"
                value={movieId}
                disabled={isEditing}
                onChange={(e) => handleMovieChange(e.target.value)}
                className="border-input bg-background h-9 w-full rounded-md border px-2.5 text-sm"
                required
              >
                <option value="">Choose movie...</option>
                {(moviesQuery.data?.items ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({m.durationMinutes} min · {m.status})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="st-branch">2. Select Branch</Label>
              <select
                id="st-branch"
                value={branchId}
                disabled={isEditing}
                onChange={(e) => handleBranchChange(e.target.value)}
                className="border-input bg-background h-9 w-full rounded-md border px-2.5 text-sm"
                required
              >
                <option value="">Choose active branch...</option>
                {(branchesQuery.data?.items ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.timezone})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="st-cinema">3. Select Cinema</Label>
              <select
                id="st-cinema"
                value={cinemaId}
                disabled={isEditing || !branchId}
                onChange={(e) => handleCinemaChange(e.target.value)}
                className="border-input bg-background h-9 w-full rounded-md border px-2.5 text-sm"
                required
              >
                <option value="">
                  {branchId ? 'Choose cinema hall...' : 'Select branch first'}
                </option>
                {(cinemasQuery.data?.items ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="st-screen">4. Select Screen</Label>
              <select
                id="st-screen"
                value={screenId}
                disabled={isEditing || !cinemaId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setScreenId(nextId);
                  const found = (screensQuery.data?.items ?? []).find((s) => s.id === nextId);
                  if (found && turnaroundMinutes === '') {
                    setTurnaroundMinutes(String(found.defaultTurnaroundMinutes));
                  }
                }}
                className="border-input bg-background h-9 w-full rounded-md border px-2.5 text-sm"
                required
              >
                <option value="">{cinemaId ? 'Choose screen...' : 'Select cinema first'}</option>
                {(screensQuery.data?.items ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.screenType} · {s.totalCapacity} seats)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="st-local-date">5. Screening Date (Branch Local)</Label>
              <Input
                id="st-local-date"
                type="date"
                value={localDate}
                onChange={(e) => setLocalDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="st-local-time">6. Start Time (24h Branch Local)</Label>
              <Input
                id="st-local-time"
                type="time"
                value={localStartTime}
                onChange={(e) => setLocalStartTime(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="st-turnaround">7. Turnaround Buffer (min)</Label>
              <Input
                id="st-turnaround"
                type="number"
                min={0}
                max={240}
                value={turnaroundMinutes}
                onChange={(e) => setTurnaroundMinutes(e.target.value)}
                placeholder={
                  selectedScreen ? String(selectedScreen.defaultTurnaroundMinutes) : '20'
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="st-language">Screening Audio Language</Label>
              <Input
                id="st-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="st-subtitle">Subtitle Language (Optional)</Label>
              <Input
                id="st-subtitle"
                value={subtitleLanguage}
                onChange={(e) => setSubtitleLanguage(e.target.value)}
                placeholder="e.g. English"
              />
            </div>
          </div>

          {!isEditing ? (
            <div className="max-w-xs space-y-1.5">
              <Label htmlFor="st-status">Initial Showtime Status</Label>
              <select
                id="st-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'DRAFT' | 'SCHEDULED' | 'PUBLISHED')}
                className="border-input bg-background h-9 w-full rounded-md border px-2.5 text-sm"
              >
                <option value="PUBLISHED">PUBLISHED (Visible in Public Catalogue)</option>
                <option value="SCHEDULED">SCHEDULED (Internal Reserve)</option>
                <option value="DRAFT">DRAFT (Unpublished)</option>
              </select>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Steps 7 & 8: Live Backend Availability, End Time & Immutable Published Layout Version */}
      <ScreenAvailabilityIndicator
        availability={availability}
        isLoading={availabilityQuery.isLoading}
      />

      {isEditing && initialShowtime ? (
        <Card className="border-sky-500/30 bg-sky-500/5">
          <CardContent className="flex items-center justify-between gap-3 py-4 text-xs">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-sky-400" />
              <span>
                Pinned Published Layout Snapshot:{' '}
                <strong>
                  v{initialShowtime.layoutVersionNumber} ({initialShowtime.layoutVersionName})
                </strong>{' '}
                · {initialShowtime.layoutTotalCapacity} seats
              </span>
            </div>
            <Badge variant="outline">Immutable Snapshot</Badge>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 9: Pricing Configuration Foundation */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">9. Pricing Configuration Foundation</CardTitle>
          <CardDescription>
            Store numeric baseline price and optional seat-category pricing rules for Phase 7–8
            booking engines (no payment flow executed here).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="st-base-price">
                Base Ticket Price ({availability?.branch.currency ?? 'Branch Currency'})
              </Label>
              <Input
                id="st-base-price"
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                placeholder="e.g. 15.00"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="st-pricing-preset">Pricing Preset / Rule Name</Label>
              <Input
                id="st-pricing-preset"
                value={pricingPresetName}
                onChange={(e) => setPricingPresetName(e.target.value)}
                placeholder="e.g. Weekend Evening IMAX"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="st-notes">Operations Notes (Internal)</Label>
              <Textarea
                id="st-notes"
                rows={1}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Private staff notes (never exposed publicly)"
              />
            </div>
          </div>

          {(seatCategoriesQuery.data ?? []).length > 0 ? (
            <div className="space-y-2 border-t pt-4">
              <p className="text-xs font-medium">
                Optional Seat Category Pricing Overrides (stored in `ticket_pricing_rules`):
              </p>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {(seatCategoriesQuery.data ?? [])
                  .filter((c) => c.isSellable)
                  .map((cat) => {
                    const entry = categoryPrices[cat.id] ?? {
                      basePrice: '',
                      categoryAdjustment: '0.00',
                      dayType: 'ALL' as PricingDayTypeValue,
                    };
                    return (
                      <div key={cat.id} className="bg-background/60 rounded-lg border p-3 text-xs">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="font-semibold">{cat.name}</span>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            x{cat.basePriceMultiplier}
                          </Badge>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <Input
                            aria-label={`${cat.name} base price`}
                            placeholder="Price"
                            value={entry.basePrice}
                            onChange={(e) =>
                              setCategoryPrices((prev) => ({
                                ...prev,
                                [cat.id]: { ...entry, basePrice: e.target.value },
                              }))
                            }
                          />
                          <Input
                            aria-label={`${cat.name} adjustment`}
                            placeholder="+/- Adj"
                            value={entry.categoryAdjustment}
                            onChange={(e) =>
                              setCategoryPrices((prev) => ({
                                ...prev,
                                [cat.id]: { ...entry, categoryAdjustment: e.target.value },
                              }))
                            }
                          />
                          <select
                            aria-label={`${cat.name} day type`}
                            value={entry.dayType}
                            onChange={(e) =>
                              setCategoryPrices((prev) => ({
                                ...prev,
                                [cat.id]: {
                                  ...entry,
                                  dayType: e.target.value as PricingDayTypeValue,
                                },
                              }))
                            }
                            className="border-input bg-background h-9 rounded-md border px-1.5 text-xs"
                          >
                            <option value="ALL">ALL</option>
                            <option value="WEEKDAY">WEEKDAY</option>
                            <option value="WEEKEND">WEEKEND</option>
                            <option value="SPECIAL_DAY">SPECIAL</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Step 10: Confirm */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-muted-foreground flex items-center gap-2 text-xs">
          {availability?.isAvailable ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>
                10. Ready to create{' '}
                {selectedMovie
                  ? `${selectedMovie.title} (${selectedMovie.durationMinutes} min)`
                  : 'showtime'}
              </span>
            </>
          ) : (
            <>
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              <span>Backend re-validates locks and GiST overlap constraints on submit.</span>
            </>
          )}
        </div>

        <div className="flex gap-3">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
            <Save className="h-4 w-4" />
            {isEditing ? 'Update Showtime' : '10. Confirm & Create Showtime'}
          </Button>
        </div>
      </div>
    </form>
  );
}
