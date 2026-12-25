'use client';

import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  Clock,
  Eye,
  Film,
  Globe2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { MoviePoster, resolveMovieMediaUrl } from '@/components/admin/movies/movie-poster';
import { MovieStatusBadge } from '@/components/admin/movies/movie-status-badge';
import { MovieCard } from '@/components/catalogue/movie-card';
import { ShowtimeCard } from '@/components/catalogue/showtime-card';
import { CustomerShell } from '@/components/customer/customer-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useCustomerMovies, useCustomerShowtimes } from '@/hooks/use-customer-experience';
import { cn } from '@/lib/utils';
import { useBranchPreference } from '@/providers/branch-preference-provider';

function formatShortDate(localDate: string): string {
  const [y, m, d] = localDate.split('-').map(Number);
  if (!y || !m || !d) return localDate;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
}

export function HomeExperience() {
  const prefersReducedMotion = useReducedMotion();
  const [spotlightSlug, setSpotlightSlug] = useState<string | null>(null);
  const [selectedShowDate, setSelectedShowDate] = useState<string>('');

  const {
    branches,
    isLoadingBranches,
    isErrorBranches,
    selectedBranchId,
    selectedBranch,
    setSelectedBranchId,
    clearSelectedBranch,
    refetchBranches,
  } = useBranchPreference();

  const nowShowingQuery = useCustomerMovies(
    {
      limit: 8,
      branchId: selectedBranchId || undefined,
      sort: 'release_desc',
    },
    '/public/movies/now-showing',
  );

  const comingSoonQuery = useCustomerMovies(
    {
      limit: 4,
      branchId: selectedBranchId || undefined,
      sort: 'release_asc',
    },
    '/public/movies/coming-soon',
  );

  const fallbackAllQuery = useCustomerMovies(
    {
      limit: 8,
      branchId: selectedBranchId || undefined,
      sort: 'release_desc',
    },
    '/public/movies',
  );

  const showtimesQuery = useCustomerShowtimes({
    branchId: selectedBranchId || undefined,
  });

  const nowShowingMovies = useMemo(() => nowShowingQuery.data?.items ?? [], [nowShowingQuery.data]);
  const comingSoonMovies = useMemo(() => comingSoonQuery.data?.items ?? [], [comingSoonQuery.data]);
  const allMovies = useMemo(() => fallbackAllQuery.data?.items ?? [], [fallbackAllQuery.data]);

  const spotlightPool = useMemo(() => {
    const source = nowShowingMovies.length > 0 ? nowShowingMovies : allMovies;
    return source.slice(0, 5);
  }, [allMovies, nowShowingMovies]);

  const featuredMovie = useMemo(() => {
    if (spotlightSlug) {
      const matched = spotlightPool.find((m) => m.slug === spotlightSlug);
      if (matched) return matched;
    }
    return spotlightPool[0] ?? comingSoonMovies[0] ?? null;
  }, [comingSoonMovies, spotlightPool, spotlightSlug]);

  const featuredBackdropUrl = resolveMovieMediaUrl(featuredMovie?.backdropUrl);

  const movieLookup = useMemo(() => {
    const map = new Map<string, { title: string; slug: string }>();
    for (const m of [...nowShowingMovies, ...allMovies, ...comingSoonMovies]) {
      map.set(m.id, { title: m.title, slug: m.slug });
    }
    return map;
  }, [allMovies, comingSoonMovies, nowShowingMovies]);

  const upcomingShowtimes = useMemo(() => showtimesQuery.data ?? [], [showtimesQuery.data]);
  const availableShowDates = useMemo(() => {
    return Array.from(new Set(upcomingShowtimes.map((st) => st.localDate))).sort((a, b) =>
      a.localeCompare(b),
    );
  }, [upcomingShowtimes]);

  const activeShowDate =
    selectedShowDate && availableShowDates.includes(selectedShowDate) ? selectedShowDate : '';

  const visibleShowtimes = useMemo(() => {
    const list = activeShowDate
      ? upcomingShowtimes.filter((st) => st.localDate === activeShowDate)
      : upcomingShowtimes;
    return list.slice(0, 6);
  }, [activeShowDate, upcomingShowtimes]);

  const isLoadingHero =
    nowShowingQuery.isLoading && fallbackAllQuery.isLoading && comingSoonQuery.isLoading;

  return (
    <CustomerShell>
      <main>
        {/* Theatrical Spotlight Stage */}
        <section className="relative overflow-hidden border-b border-white/[0.08] bg-[#06060a]">
          {featuredBackdropUrl ? (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-cover bg-center opacity-35 transition-[background-image] duration-500"
              style={{ backgroundImage: `url(${featuredBackdropUrl})` }}
            />
          ) : null}
          <div
            aria-hidden="true"
            className="from-background via-background/80 to-background/35 absolute inset-0 bg-gradient-to-t"
          />
          <div
            aria-hidden="true"
            className="from-background via-background/60 absolute inset-0 bg-gradient-to-r to-transparent"
          />

          <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-16">
            {selectedBranch ? (
              <div className="mb-6 inline-flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.1] bg-[#101016]/90 px-3 py-1.5 text-xs backdrop-blur-sm">
                <MapPin className="text-primary h-3.5 w-3.5" aria-hidden="true" />
                <span className="text-zinc-200">
                  Showing schedule for <strong className="text-white">{selectedBranch.name}</strong>{' '}
                  ({selectedBranch.city})
                </span>
                <button
                  type="button"
                  onClick={clearSelectedBranch}
                  className="text-primary hover:underline focus-visible:outline-none"
                >
                  Show all
                </button>
              </div>
            ) : null}

            {isLoadingHero ? (
              <div className="grid items-center gap-8 md:grid-cols-[230px_1fr]">
                <div className="bg-muted/70 aspect-[2/3] w-44 animate-pulse rounded-xl md:w-[230px]" />
                <div className="space-y-4">
                  <div className="bg-muted/70 h-6 w-40 animate-pulse rounded" />
                  <div className="bg-muted/70 h-12 w-3/4 animate-pulse rounded" />
                  <div className="bg-muted/70 h-20 w-full max-w-2xl animate-pulse rounded" />
                </div>
              </div>
            ) : featuredMovie ? (
              <div className="space-y-8">
                <motion.div
                  key={featuredMovie.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, ease: 'easeOut' }}
                  className="grid items-center gap-8 md:grid-cols-[230px_1fr] lg:gap-12"
                >
                  <MoviePoster
                    src={featuredMovie.posterUrl}
                    alt={`${featuredMovie.title} poster`}
                    className="aspect-[2/3] w-44 border-white/15 shadow-2xl md:w-[230px]"
                  />

                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <MovieStatusBadge status={featuredMovie.status} />
                      {featuredMovie.ageRating ? (
                        <Badge variant="outline" className="font-mono text-xs">
                          {featuredMovie.ageRating}
                        </Badge>
                      ) : null}
                      {featuredMovie.genres.slice(0, 3).map((genre) => (
                        <Badge key={genre.id} variant="secondary" className="font-normal">
                          {genre.name}
                        </Badge>
                      ))}
                    </div>

                    <div className="space-y-2.5">
                      <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-5xl">
                        {featuredMovie.title}
                      </h1>
                      {featuredMovie.description ? (
                        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
                          {featuredMovie.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-5 text-sm text-zinc-300 tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="text-primary h-4 w-4" aria-hidden="true" />
                        {featuredMovie.durationMinutes} min
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Globe2 className="text-primary h-4 w-4" aria-hidden="true" />
                        {featuredMovie.language}
                      </span>
                      {featuredMovie.releaseDate ? (
                        <span>Released {featuredMovie.releaseDate}</span>
                      ) : null}
                      <span>
                        {featuredMovie.availableBranchCount}{' '}
                        {featuredMovie.availableBranchCount === 1 ? 'branch' : 'branches'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      {featuredMovie.upcomingShowtimeCount > 0 ? (
                        <Button type="button" size="lg" asChild>
                          <Link
                            href={`/movies/${featuredMovie.slug}${selectedBranchId ? `?branch=${encodeURIComponent(selectedBranchId)}` : ''}#showtimes`}
                          >
                            <Ticket className="h-4 w-4" aria-hidden="true" />
                            Book Showtime
                          </Link>
                        </Button>
                      ) : null}
                      <Button type="button" size="lg" variant="outline" asChild>
                        <Link
                          href={`/movies/${featuredMovie.slug}${selectedBranchId ? `?branch=${encodeURIComponent(selectedBranchId)}` : ''}`}
                        >
                          Film Details
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </motion.div>

                {/* Interactive Filmstrip Switcher */}
                {spotlightPool.length > 1 ? (
                  <div className="space-y-2.5 border-t border-white/[0.08] pt-5">
                    <p className="text-xs font-medium text-zinc-400">Spotlight reel</p>
                    <div className="flex gap-2.5 overflow-x-auto pb-1">
                      {spotlightPool.map((item) => {
                        const isSelected = item.id === featuredMovie.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSpotlightSlug(item.slug)}
                            className={cn(
                              'flex shrink-0 items-center gap-2.5 rounded-lg border p-1.5 pr-3 text-left transition-colors',
                              isSelected
                                ? 'border-primary bg-white/[0.09] text-white'
                                : 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-white',
                            )}
                          >
                            <MoviePoster
                              src={item.posterUrl}
                              alt=""
                              className="aspect-[2/3] h-11 w-8 shrink-0 rounded border-0"
                            />
                            <div className="max-w-36 min-w-0">
                              <p className="truncate text-xs font-medium">{item.title}</p>
                              <p className="font-mono text-[11px] text-zinc-400 tabular-nums">
                                {item.durationMinutes}m · {item.language}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="mx-auto max-w-2xl rounded-2xl border border-white/[0.09] bg-[#101016]/80 p-8 text-center sm:p-12">
                <Film className="text-primary mx-auto mb-4 h-9 w-9" aria-hidden="true" />
                <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Scenovix Cinemas
                </h1>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed sm:text-base">
                  No published films match this branch filter right now. Clear your branch selection
                  or explore all cinema venues.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  {selectedBranchId ? (
                    <Button type="button" variant="outline" onClick={clearSelectedBranch}>
                      Show All Branches
                    </Button>
                  ) : null}
                  <Button type="button" asChild>
                    <Link href="/branches">Explore Branches</Link>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Quick Book Showtimes Strip */}
        {(showtimesQuery.isLoading || upcomingShowtimes.length > 0) && (
          <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  Quick Book Showtimes
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  Jump directly to live 3D seat selection for upcoming screenings.
                </p>
              </div>

              {availableShowDates.length > 1 ? (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setSelectedShowDate('')}
                    className={cn(
                      'shrink-0 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                      activeShowDate === ''
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:text-white',
                    )}
                  >
                    All Dates
                  </button>
                  {availableShowDates.slice(0, 5).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSelectedShowDate(activeShowDate === d ? '' : d)}
                      className={cn(
                        'shrink-0 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                        activeShowDate === d
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:text-white',
                      )}
                    >
                      {formatShortDate(d)}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {showtimesQuery.isLoading ? (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="bg-muted/60 h-44 animate-pulse rounded-xl" />
                ))}
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {visibleShowtimes.map((st) => {
                  const movieMeta = movieLookup.get(st.movieId);
                  return (
                    <ShowtimeCard
                      key={st.id}
                      showtime={st}
                      movieTitle={movieMeta?.title}
                      movieSlug={movieMeta?.slug}
                    />
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Now Showing Section */}
        <section className="mx-auto max-w-7xl border-t border-white/[0.06] px-4 py-12 sm:px-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                Now Showing
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                {selectedBranch
                  ? `Currently screening at ${selectedBranch.name}.`
                  : 'Films currently screening across active Scenovix cinema branches.'}
              </p>
            </div>
            <Button type="button" variant="ghost" size="sm" asChild>
              <Link href="/now-showing">
                All Now Showing
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>

          {nowShowingQuery.isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="bg-muted/60 aspect-[2/3] animate-pulse rounded-xl" />
              ))}
            </div>
          ) : nowShowingQuery.isError ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
                <p className="text-muted-foreground text-sm">
                  Unable to load Now Showing movies right now.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void nowShowingQuery.refetch()}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </Button>
              </CardContent>
            </Card>
          ) : nowShowingMovies.length === 0 ? (
            <Card>
              <CardContent className="space-y-3 py-10 text-center">
                <p className="text-muted-foreground text-sm">
                  {selectedBranch
                    ? `No Now Showing films are scheduled at ${selectedBranch.name}.`
                    : 'No Now Showing titles are currently published.'}
                </p>
                {selectedBranchId ? (
                  <Button type="button" size="sm" variant="outline" onClick={clearSelectedBranch}>
                    Show All Branches
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {nowShowingMovies.map((movie) => (
                <MovieCard
                  key={movie.id}
                  movie={movie}
                  selectedBranchId={selectedBranchId || undefined}
                />
              ))}
            </div>
          )}
        </section>

        {/* Coming Soon Section */}
        <section className="border-y border-white/[0.06] bg-[#0b0b11]">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-primary mb-1 inline-flex items-center gap-1.5 text-xs font-medium">
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upcoming schedule</span>
                </div>
                <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  Coming Soon
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  Upcoming releases arriving across Scenovix halls.
                </p>
              </div>
              <Button type="button" variant="ghost" size="sm" asChild>
                <Link href="/coming-soon">
                  Explore Coming Soon
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>

            {comingSoonQuery.isLoading ? (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="bg-muted/60 aspect-[2/3] animate-pulse rounded-xl" />
                ))}
              </div>
            ) : comingSoonMovies.length === 0 ? (
              <div className="text-muted-foreground rounded-xl border border-dashed border-white/[0.1] py-10 text-center text-sm">
                No upcoming releases are listed at this time.
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {comingSoonMovies.map((movie) => (
                  <MovieCard
                    key={movie.id}
                    movie={movie}
                    selectedBranchId={selectedBranchId || undefined}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Branch Discovery Section */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                Cinema Branches
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Select a venue to filter screenings by hall, currency, and local showtimes.
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href="/branches">
                All Branches
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>

          {isLoadingBranches ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-muted/60 h-44 animate-pulse rounded-xl" />
              ))}
            </div>
          ) : isErrorBranches ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
                <p className="text-muted-foreground text-sm">
                  Unable to load active branches right now.
                </p>
                <Button type="button" size="sm" variant="outline" onClick={refetchBranches}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </Button>
              </CardContent>
            </Card>
          ) : branches.length === 0 ? (
            <div className="text-muted-foreground rounded-xl border border-dashed border-white/[0.1] py-10 text-center text-sm">
              No active cinema branches are available yet.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {branches.slice(0, 6).map((branch) => {
                const isPreferred = branch.id === selectedBranchId;
                return (
                  <Card
                    key={branch.id}
                    className={cn(
                      'flex flex-col justify-between transition-colors',
                      isPreferred ? 'border-primary/50 bg-[#14141d]' : 'hover:border-white/20',
                    )}
                  >
                    <CardContent className="flex h-full flex-col justify-between gap-4 pt-6">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-base font-semibold text-white">{branch.name}</h3>
                            <p className="text-muted-foreground text-xs">
                              {branch.area ? `${branch.area}, ` : ''}
                              {branch.city}, {branch.country}
                            </p>
                          </div>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {branch.code}
                          </Badge>
                        </div>

                        <p className="text-muted-foreground text-xs leading-relaxed">
                          {branch.address}
                        </p>

                        <div className="text-muted-foreground flex flex-wrap gap-1.5 pt-1 text-[11px] tabular-nums">
                          <Badge variant="secondary">
                            {branch.cinemaCount} {branch.cinemaCount === 1 ? 'hall' : 'halls'}
                          </Badge>
                          <Badge variant="secondary">
                            {branch.screenCount} {branch.screenCount === 1 ? 'screen' : 'screens'}
                          </Badge>
                          <Badge variant="outline">
                            {branch.openingTime.slice(0, 5)} – {branch.closingTime.slice(0, 5)}
                          </Badge>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2">
                        <Button
                          type="button"
                          size="xs"
                          variant={isPreferred ? 'secondary' : 'outline'}
                          onClick={() =>
                            isPreferred ? clearSelectedBranch() : setSelectedBranchId(branch.id)
                          }
                        >
                          {isPreferred ? (
                            <>
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              Preferred
                            </>
                          ) : (
                            'Set Preferred'
                          )}
                        </Button>
                        <Button type="button" size="xs" className="flex-1" asChild>
                          <Link href={`/branches/${branch.slug}`}>
                            View Branch
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* Cinema Experience Overview */}
        <section className="border-t border-white/[0.06] bg-[#0b0b11]">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
            <div className="mb-8 max-w-2xl">
              <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                Built around live seats and fast entry
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Pick a hall, inspect your 3D view from any seat, and enter with an encrypted QR
                pass.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardContent className="space-y-2.5 pt-6">
                  <Building2 className="text-primary h-5 w-5" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-white">Local Showtimes in ৳</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    Every branch displays exact Dhaka schedules, available halls, and transparent
                    whole-Taka ticket pricing.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-2.5 pt-6">
                  <Eye className="text-primary h-5 w-5" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-white">3D Seat Sightline Preview</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    Preview the curved screen angle, hall depth, and sweet-spot rows inside our
                    interactive 3D auditorium view before booking.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-2.5 pt-6">
                  <ShieldCheck className="text-primary h-5 w-5" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-white">Live Sync &amp; QR Entry</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    Online bookings and branch POS counters share live seat locks, issuing
                    single-use QR passes verified at the gate.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>
      </main>
    </CustomerShell>
  );
}
