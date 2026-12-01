'use client';

import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  Clock,
  Film,
  Globe2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Ticket,
} from 'lucide-react';
import Link from 'next/link';

import { MoviePoster, resolveMovieMediaUrl } from '@/components/admin/movies/movie-poster';
import { MovieStatusBadge } from '@/components/admin/movies/movie-status-badge';
import { MovieCard } from '@/components/catalogue/movie-card';
import { CustomerShell } from '@/components/customer/customer-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useCustomerMovies } from '@/hooks/use-customer-experience';
import { useBranchPreference } from '@/providers/branch-preference-provider';

export function HomeExperience() {
  const prefersReducedMotion = useReducedMotion();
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
      limit: 4,
      branchId: selectedBranchId || undefined,
      sort: 'release_desc',
    },
    '/public/movies',
  );

  const nowShowingMovies = nowShowingQuery.data?.items ?? [];
  const comingSoonMovies = comingSoonQuery.data?.items ?? [];
  const allMovies = fallbackAllQuery.data?.items ?? [];

  const featuredMovie = nowShowingMovies[0] ?? allMovies[0] ?? comingSoonMovies[0] ?? null;
  const featuredBackdropUrl = resolveMovieMediaUrl(featuredMovie?.backdropUrl);

  const isLoadingHero =
    nowShowingQuery.isLoading && fallbackAllQuery.isLoading && comingSoonQuery.isLoading;

  return (
    <CustomerShell>
      <main>
        {/* Hero Spotlight */}
        <section className="border-border/80 relative overflow-hidden border-b bg-zinc-950">
          {featuredBackdropUrl ? (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-cover bg-center opacity-30"
              style={{ backgroundImage: `url(${featuredBackdropUrl})` }}
            />
          ) : null}
          <div
            aria-hidden="true"
            className="from-background via-background/85 to-background/40 absolute inset-0 bg-gradient-to-t"
          />

          <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-20">
            {selectedBranch ? (
              <div className="bg-card/85 border-border/80 mb-6 inline-flex flex-wrap items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs">
                <MapPin className="text-primary h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Browsing for <strong>{selectedBranch.name}</strong> ({selectedBranch.city})
                </span>
                <button
                  type="button"
                  onClick={clearSelectedBranch}
                  className="text-primary hover:underline focus-visible:outline-none"
                >
                  Clear filter
                </button>
              </div>
            ) : null}

            {isLoadingHero ? (
              <div className="grid items-center gap-8 md:grid-cols-[240px_1fr]">
                <div className="bg-muted/70 aspect-[2/3] w-48 animate-pulse rounded-xl md:w-60" />
                <div className="space-y-4">
                  <div className="bg-muted/70 h-6 w-40 animate-pulse rounded" />
                  <div className="bg-muted/70 h-12 w-3/4 animate-pulse rounded" />
                  <div className="bg-muted/70 h-20 w-full max-w-2xl animate-pulse rounded" />
                </div>
              </div>
            ) : featuredMovie ? (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                className="grid items-center gap-8 md:grid-cols-[240px_1fr] lg:gap-12"
              >
                <MoviePoster
                  src={featuredMovie.posterUrl}
                  alt={`${featuredMovie.title} poster`}
                  className="aspect-[2/3] w-48 shadow-2xl md:w-60"
                />

                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <MovieStatusBadge status={featuredMovie.status} />
                    {featuredMovie.ageRating ? (
                      <Badge variant="outline" className="font-mono">
                        {featuredMovie.ageRating}
                      </Badge>
                    ) : null}
                    {featuredMovie.genres.slice(0, 3).map((genre) => (
                      <Badge key={genre.id} variant="secondary">
                        {genre.name}
                      </Badge>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
                      {featuredMovie.title}
                    </h1>
                    {featuredMovie.description ? (
                      <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed sm:text-base">
                        {featuredMovie.description}
                      </p>
                    ) : null}
                  </div>

                  <div className="text-muted-foreground flex flex-wrap items-center gap-5 text-sm">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="text-primary h-4 w-4" aria-hidden="true" />
                      {featuredMovie.durationMinutes} min
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Globe2 className="text-primary h-4 w-4" aria-hidden="true" />
                      {featuredMovie.language}
                    </span>
                    {featuredMovie.releaseDate ? (
                      <span>Release: {featuredMovie.releaseDate}</span>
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
                          Explore Showtimes
                        </Link>
                      </Button>
                    ) : null}
                    <Button type="button" size="lg" variant="outline" asChild>
                      <Link
                        href={`/movies/${featuredMovie.slug}${selectedBranchId ? `?branch=${encodeURIComponent(selectedBranchId)}` : ''}`}
                      >
                        View Details
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </div>
              </motion.div>
            ) : (
              <div className="border-border/80 bg-card/60 mx-auto max-w-2xl rounded-2xl border p-8 text-center sm:p-12">
                <Film className="text-primary mx-auto mb-4 h-10 w-10" aria-hidden="true" />
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  Welcome to Scenovix Cinemas
                </h1>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed sm:text-base">
                  No published films are currently listed for this selection. Check active cinema
                  branches or clear your branch filter to see upcoming programming.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  {selectedBranchId ? (
                    <Button type="button" variant="outline" onClick={clearSelectedBranch}>
                      Show All Branches
                    </Button>
                  ) : null}
                  <Button type="button" asChild>
                    <Link href="/branches">Explore Cinema Branches</Link>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Now Showing Section */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Now Showing</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                {selectedBranch
                  ? `Currently screening at ${selectedBranch.name}.`
                  : 'Films currently screening across active Scenovix cinema branches.'}
              </p>
            </div>
            <Button type="button" variant="ghost" size="sm" asChild>
              <Link href="/now-showing">
                View All Now Showing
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
                    ? `No Now Showing films are currently scheduled at ${selectedBranch.name}.`
                    : 'No Now Showing titles are currently published.'}
                </p>
                {selectedBranchId ? (
                  <Button type="button" size="sm" variant="outline" onClick={clearSelectedBranch}>
                    Show Movies Across All Branches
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
        <section className="border-border/70 bg-card/25 border-y">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-primary mb-1 inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Upcoming Releases
                </div>
                <h2 className="text-2xl font-bold tracking-tight">Coming Soon</h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  Preview upcoming films scheduled to premiere across Scenovix cinemas.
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
              <div className="border-border/80 text-muted-foreground rounded-xl border border-dashed py-10 text-center text-sm">
                No upcoming Coming Soon releases are listed at this time.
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
              <h2 className="text-2xl font-bold tracking-tight">Explore Cinema Branches</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Discover active venues, auditorium counts, opening hours, and branch-local
                screenings.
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
            <div className="border-border/80 text-muted-foreground rounded-xl border border-dashed py-10 text-center text-sm">
              No active cinema branches are available yet.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {branches.slice(0, 6).map((branch) => {
                const isPreferred = branch.id === selectedBranchId;
                return (
                  <Card key={branch.id} className="flex flex-col justify-between">
                    <CardContent className="flex h-full flex-col justify-between gap-4 pt-6">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-base font-bold">{branch.name}</h3>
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

                        <div className="text-muted-foreground flex flex-wrap gap-2 pt-1 text-[11px]">
                          <Badge variant="secondary">
                            {branch.cinemaCount} {branch.cinemaCount === 1 ? 'hall' : 'halls'}
                          </Badge>
                          <Badge variant="secondary">
                            {branch.screenCount} {branch.screenCount === 1 ? 'screen' : 'screens'}
                          </Badge>
                          <Badge variant="outline">{branch.timezone}</Badge>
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

        {/* How Booking Works & Cinema Standard */}
        <section className="border-border/70 bg-card/25 border-t">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
            <div className="mb-8 max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight">
                Designed for Clarity at Every Seat
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                From multi-branch discovery to live synchronized inventory, Scenovix keeps local
                timetables and availability transparent.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              <Card>
                <CardContent className="space-y-2.5 pt-6">
                  <Building2 className="text-primary h-6 w-6" aria-hidden="true" />
                  <h3 className="text-base font-semibold">1. Pick Your Cinema Branch</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    Browse every active Scenovix location with accurate local hours, available
                    screens, and curated films per branch.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-2.5 pt-6">
                  <CalendarClock className="text-primary h-6 w-6" aria-hidden="true" />
                  <h3 className="text-base font-semibold">2. Check Local Showtimes</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    Screening schedules automatically display in each venue&apos;s official local
                    timezone alongside live seat availability counts.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-2.5 pt-6">
                  <ShieldCheck className="text-primary h-6 w-6" aria-hidden="true" />
                  <h3 className="text-base font-semibold">3. Secure Account Entry</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    Sign in once with HTTP-only session security to continue toward online seat
                    selection and reservation checkout.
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
