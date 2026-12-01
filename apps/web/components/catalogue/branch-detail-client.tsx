'use client';

import {
  ArrowLeft,
  Building2,
  CalendarClock,
  Check,
  Clock,
  Film,
  Globe2,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { MovieCard } from '@/components/catalogue/movie-card';
import { ShowtimeCard } from '@/components/catalogue/showtime-card';
import { CustomerShell } from '@/components/customer/customer-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useCustomerBranchDetail } from '@/hooks/use-customer-experience';
import { cn } from '@/lib/utils';
import { useBranchPreference } from '@/providers/branch-preference-provider';

export function BranchDetailClient({ branchSlug }: { branchSlug: string }) {
  const query = useCustomerBranchDetail(branchSlug);
  const { selectedBranchId, setSelectedBranchId, clearSelectedBranch } = useBranchPreference();
  const [selectedMovieId, setSelectedMovieId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>('');

  const branch = query.data;

  const movieLookup = useMemo(() => {
    const map = new Map<string, { title: string; slug: string }>();
    for (const m of branch?.movies ?? []) {
      map.set(m.id, { title: m.title, slug: m.slug });
    }
    return map;
  }, [branch?.movies]);

  const availableDates = useMemo(() => {
    const showtimes = branch?.showtimes ?? [];
    const filteredByMovie = selectedMovieId
      ? showtimes.filter((st) => st.movieId === selectedMovieId)
      : showtimes;
    return Array.from(new Set(filteredByMovie.map((st) => st.localDate))).sort((a, b) =>
      a.localeCompare(b),
    );
  }, [branch?.showtimes, selectedMovieId]);

  const filteredShowtimes = useMemo(() => {
    return (branch?.showtimes ?? []).filter((st) => {
      if (selectedMovieId && st.movieId !== selectedMovieId) return false;
      if (selectedDate && st.localDate !== selectedDate) return false;
      return true;
    });
  }, [branch?.showtimes, selectedDate, selectedMovieId]);

  if (query.isLoading) {
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-10 sm:px-6" aria-busy="true">
          <div className="bg-muted/60 h-44 animate-pulse rounded-xl" />
          <div className="grid gap-4 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-muted/60 h-48 animate-pulse rounded-xl" />
            ))}
          </div>
        </main>
      </CustomerShell>
    );
  }

  if (query.isError || !branch) {
    const statusCode = (query.error as { statusCode?: number } | null)?.statusCode;
    const isNotFound = statusCode === 404 || !query.isError;
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6">
          <Card>
            <CardContent className="space-y-4 py-16 text-center">
              <h1 className="text-lg font-semibold">
                {isNotFound ? 'Cinema branch not found' : 'Unable to load cinema branch'}
              </h1>
              <p className="text-muted-foreground text-sm">
                {isNotFound
                  ? 'This cinema location is either inactive or no longer published.'
                  : 'We could not load this branch right now. Please retry.'}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                {!isNotFound ? (
                  <Button type="button" size="sm" onClick={() => void query.refetch()}>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Retry
                  </Button>
                ) : null}
                <Button type="button" variant="outline" size="sm" asChild>
                  <Link href="/branches">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    All Cinema Branches
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </CustomerShell>
    );
  }

  const isPreferred = selectedBranchId === branch.id;

  return (
    <CustomerShell>
      <section className="border-border/80 border-b bg-zinc-950/90">
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6">
          <Button type="button" variant="ghost" size="sm" asChild>
            <Link href="/branches">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              All Cinema Branches
            </Link>
          </Button>

          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="font-mono">
                  {branch.code}
                </Badge>
                <Badge variant="secondary">
                  {branch.cinemaCount} {branch.cinemaCount === 1 ? 'Cinema Hall' : 'Cinema Halls'}
                </Badge>
                <Badge variant="secondary">
                  {branch.screenCount} {branch.screenCount === 1 ? 'Screen' : 'Screens'}
                </Badge>
              </div>

              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{branch.name}</h1>

              <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
                <MapPin className="text-primary h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {branch.address}
                  {branch.area ? `, ${branch.area}` : ''}, {branch.city}, {branch.country}
                  {branch.postalCode ? ` ${branch.postalCode}` : ''}
                </span>
              </p>

              <div className="text-muted-foreground flex flex-wrap items-center gap-4 text-xs sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="text-primary h-4 w-4" aria-hidden="true" />
                  Open {branch.openingTime.slice(0, 5)} – {branch.closingTime.slice(0, 5)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Globe2 className="text-primary h-4 w-4" aria-hidden="true" />
                  Timezone: {branch.timezone} · Currency: {branch.currency}
                </span>
              </div>

              {branch.description ? (
                <p className="text-muted-foreground max-w-3xl text-sm leading-relaxed">
                  {branch.description}
                </p>
              ) : null}
            </div>

            <div className="shrink-0">
              <Button
                type="button"
                variant={isPreferred ? 'secondary' : 'default'}
                onClick={() =>
                  isPreferred ? clearSelectedBranch() : setSelectedBranchId(branch.id)
                }
              >
                {isPreferred ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    Preferred Cinema Branch
                  </>
                ) : (
                  'Set as Preferred Cinema'
                )}
              </Button>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        {/* Showtimes at this Branch */}
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <CalendarClock className="text-primary h-5 w-5" aria-hidden="true" />
                Showtimes at {branch.name}
              </CardTitle>
              <CardDescription>
                All times displayed in branch timezone: {branch.timezone}.
              </CardDescription>
            </div>

            {branch.movies.length > 0 ? (
              <select
                aria-label="Filter branch showtimes by movie"
                value={selectedMovieId}
                onChange={(e) => {
                  setSelectedMovieId(e.target.value);
                  setSelectedDate('');
                }}
                className="border-input bg-background h-9 rounded-md border px-3 text-sm"
              >
                <option value="">All Movies ({branch.movies.length})</option>
                {branch.movies.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            ) : null}
          </CardHeader>

          <CardContent className="space-y-5">
            {availableDates.length > 0 ? (
              <div
                role="tablist"
                aria-label="Branch showtime dates"
                className="flex items-center gap-2 overflow-x-auto pb-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedDate === ''}
                  onClick={() => setSelectedDate('')}
                  className={cn(
                    'shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium',
                    selectedDate === ''
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border/80 bg-background/60 text-muted-foreground hover:text-foreground',
                  )}
                >
                  All Dates ({availableDates.length})
                </button>
                {availableDates.map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="tab"
                    aria-selected={selectedDate === d}
                    onClick={() => setSelectedDate(selectedDate === d ? '' : d)}
                    className={cn(
                      'shrink-0 rounded-lg border px-3 py-1.5 font-mono text-xs font-medium',
                      selectedDate === d
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border/80 bg-background/60 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {d}
                  </button>
                ))}
              </div>
            ) : null}

            {filteredShowtimes.length === 0 ? (
              <div className="border-border/70 text-muted-foreground rounded-xl border border-dashed py-10 text-center text-sm">
                No upcoming published showtimes are currently scheduled at this branch.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {filteredShowtimes.map((st) => {
                  const movieMeta = movieLookup.get(st.movieId);
                  return (
                    <ShowtimeCard
                      key={st.id}
                      showtime={st}
                      movieTitle={movieMeta?.title}
                      movieSlug={movieMeta?.slug}
                      hideBranchName
                    />
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Movies Playing Here */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Film className="text-primary h-5 w-5" aria-hidden="true" />
            <h2 className="text-xl font-bold tracking-tight">Movies at This Location</h2>
          </div>

          {branch.movies.length === 0 ? (
            <div className="border-border/70 text-muted-foreground rounded-xl border border-dashed py-10 text-center text-sm">
              No films are currently assigned to {branch.name}.
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {branch.movies.map((movie) => (
                <MovieCard key={movie.id} movie={movie} selectedBranchId={branch.id} />
              ))}
            </div>
          )}
        </section>

        {/* Auditoriums & Screens */}
        {branch.cinemas.length > 0 ? (
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Building2 className="text-primary h-5 w-5" aria-hidden="true" />
              <h2 className="text-xl font-bold tracking-tight">Cinema Halls & Screens</h2>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {branch.cinemas.map((cinema) => (
                <Card key={cinema.id}>
                  <CardHeader>
                    <CardTitle className="text-base">{cinema.name}</CardTitle>
                    <CardDescription>
                      Code {cinema.code}
                      {cinema.locationWithinBranch ? ` · ${cinema.locationWithinBranch}` : ''}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {cinema.screens.length === 0 ? (
                      <p className="text-muted-foreground text-xs">No active screens listed.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {cinema.screens.map((sc) => (
                          <Badge key={sc.id} variant="outline" className="py-1 text-xs">
                            Screen {sc.screenNumber}: {sc.name} ({sc.screenType.replace(/_/g, ' ')})
                          </Badge>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        ) : null}
      </main>
    </CustomerShell>
  );
}
