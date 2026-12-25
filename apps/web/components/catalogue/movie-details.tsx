'use client';

import type { PublicMovieDetailDto } from '@scenovix/shared';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  Clock,
  Globe2,
  PlayCircle,
  Subtitles,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';

import { MoviePoster, resolveMovieMediaUrl } from '@/components/admin/movies/movie-poster';
import { MovieStatusBadge } from '@/components/admin/movies/movie-status-badge';
import { MovieTrailerDialog } from '@/components/catalogue/movie-trailer-dialog';
import { ShowtimeCard } from '@/components/catalogue/showtime-card';
import { CustomerShell } from '@/components/customer/customer-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { useBranchPreference } from '@/providers/branch-preference-provider';

function formatReadableDateLabel(localDate: string): { short: string; full: string } {
  const [y, m, d] = localDate.split('-').map(Number);
  if (!y || !m || !d) return { short: localDate, full: localDate };
  const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const short = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate);
  const full = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate);
  return { short, full };
}

export function MovieDetails({ movie }: { movie: PublicMovieDetailDto }) {
  const searchParams = useSearchParams();
  const { selectedBranchId: preferredBranchId } = useBranchPreference();

  const initialBranch = useMemo(() => {
    const fromQuery = searchParams.get('branch') ?? '';
    if (fromQuery && movie.branches.some((b) => b.branchId === fromQuery)) {
      return fromQuery;
    }
    if (preferredBranchId && movie.branches.some((b) => b.branchId === preferredBranchId)) {
      return preferredBranchId;
    }
    return '';
  }, [movie.branches, preferredBranchId, searchParams]);

  const [branchOverride, setBranchOverride] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => searchParams.get('date') ?? '');
  const [trailerOpen, setTrailerOpen] = useState(false);

  const selectedBranchId = branchOverride !== null ? branchOverride : initialBranch;

  const resolvedBackdrop = resolveMovieMediaUrl(movie.backdropUrl);

  const branchFilteredShowtimes = useMemo(() => {
    if (!selectedBranchId) return movie.showtimes;
    return movie.showtimes.filter((st) => st.branchId === selectedBranchId);
  }, [movie.showtimes, selectedBranchId]);

  const availableDates = useMemo(() => {
    const dateSet = new Set(branchFilteredShowtimes.map((st) => st.localDate));
    return Array.from(dateSet).sort((a, b) => a.localeCompare(b));
  }, [branchFilteredShowtimes]);

  const activeSelectedDate =
    selectedDate && availableDates.includes(selectedDate) ? selectedDate : '';

  const filteredShowtimes = useMemo(() => {
    if (!activeSelectedDate) return branchFilteredShowtimes;
    return branchFilteredShowtimes.filter((st) => st.localDate === activeSelectedDate);
  }, [activeSelectedDate, branchFilteredShowtimes]);

  const showtimesByDate = useMemo(() => {
    const map = new Map<string, typeof filteredShowtimes>();
    for (const st of filteredShowtimes) {
      const list = map.get(st.localDate) ?? [];
      list.push(st);
      map.set(st.localDate, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredShowtimes]);

  const castList = movie.castAndCrew.filter((c) => c.creditType === 'CAST');
  const crewList = movie.castAndCrew.filter((c) => c.creditType === 'CREW');

  return (
    <CustomerShell>
      {/* Backdrop Hero */}
      <section className="border-border/80 relative overflow-hidden border-b bg-zinc-950/90">
        {resolvedBackdrop ? (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-cover bg-center opacity-25 blur-[2px]"
            style={{ backgroundImage: `url(${resolvedBackdrop})` }}
          />
        ) : null}
        <div
          aria-hidden="true"
          className="from-background via-background/80 to-background/30 absolute inset-0 bg-gradient-to-t"
        />

        <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
          <Button type="button" variant="ghost" size="sm" className="mb-6" asChild>
            <Link href="/movies">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Movie Catalogue
            </Link>
          </Button>

          <div className="grid gap-8 md:grid-cols-[240px_1fr]">
            <MoviePoster
              src={movie.posterUrl}
              alt={`${movie.title} poster`}
              className="aspect-[2/3] w-48 shadow-2xl md:w-60"
            />

            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <MovieStatusBadge status={movie.status} />
                {movie.ageRating ? (
                  <Badge variant="outline" className="font-mono">
                    {movie.ageRating}
                    {movie.ageRatingSystem ? ` (${movie.ageRatingSystem})` : ''}
                  </Badge>
                ) : null}
                {movie.genres.map((genre) => (
                  <Badge key={genre.id} variant="secondary">
                    {genre.name}
                  </Badge>
                ))}
              </div>

              <div>
                <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{movie.title}</h1>
                {movie.originalTitle && movie.originalTitle !== movie.title ? (
                  <p className="text-muted-foreground mt-1 text-sm">{movie.originalTitle}</p>
                ) : null}
              </div>

              <div className="text-muted-foreground flex flex-wrap items-center gap-5 text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="text-primary h-4 w-4" aria-hidden="true" />
                  {movie.durationMinutes} min
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Globe2 className="text-primary h-4 w-4" aria-hidden="true" />
                  {movie.language}
                </span>
                {movie.subtitleLanguages.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Subtitles className="text-primary h-4 w-4" aria-hidden="true" />
                    Subtitles: {movie.subtitleLanguages.join(', ')}
                  </span>
                ) : null}
                {movie.releaseDate ? <span>Release: {movie.releaseDate}</span> : null}
                {movie.director ? <span>Director: {movie.director}</span> : null}
              </div>

              {movie.description ? (
                <p className="text-base font-medium">{movie.description}</p>
              ) : null}
              {movie.fullSynopsis ? (
                <p className="text-muted-foreground max-w-3xl text-sm leading-relaxed">
                  {movie.fullSynopsis}
                </p>
              ) : null}

              <div className="flex flex-wrap gap-3 pt-2">
                {movie.showtimes.length > 0 ? (
                  <Button type="button" asChild>
                    <a href="#showtimes">
                      <CalendarClock className="h-4 w-4" aria-hidden="true" />
                      Browse Showtimes
                    </a>
                  </Button>
                ) : null}
                {movie.trailerUrl ? (
                  <Button type="button" variant="outline" onClick={() => setTrailerOpen(true)}>
                    <PlayCircle className="text-primary h-4 w-4" aria-hidden="true" />
                    Watch Trailer
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </section>

      {movie.trailerUrl ? (
        <MovieTrailerDialog
          open={trailerOpen}
          onOpenChange={setTrailerOpen}
          title={movie.title}
          trailerUrl={movie.trailerUrl}
        />
      ) : null}

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-8 sm:px-6">
        {/* Available Branches & Published Showtimes */}
        <section id="showtimes" aria-labelledby="showtimes-heading">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle id="showtimes-heading" className="flex items-center gap-2 text-lg">
                  <CalendarClock className="text-primary h-5 w-5" aria-hidden="true" />
                  Available Showtimes & Branches
                </CardTitle>
                <CardDescription>
                  Select a cinema branch and local date to view published showtimes in that
                  branch&apos;s timezone and continue to seat selection.
                </CardDescription>
              </div>

              {movie.branches.length > 0 ? (
                <select
                  aria-label="Filter showtimes by branch"
                  value={selectedBranchId}
                  onChange={(e) => setBranchOverride(e.target.value)}
                  className="border-input bg-background h-9 rounded-md border px-3 text-sm"
                >
                  <option value="">All Branches ({movie.branches.length})</option>
                  {movie.branches.map((branch) => (
                    <option key={branch.branchId} value={branch.branchId}>
                      {branch.branchName} ({branch.city})
                    </option>
                  ))}
                </select>
              ) : null}
            </CardHeader>

            <CardContent className="space-y-6">
              {movie.branches.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {movie.branches.map((b) => (
                    <button
                      key={b.branchId}
                      type="button"
                      onClick={() =>
                        setBranchOverride(selectedBranchId === b.branchId ? '' : b.branchId)
                      }
                      className={cn(
                        'focus-visible:ring-ring inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
                        selectedBranchId === b.branchId
                          ? 'border-primary bg-primary/15 text-foreground'
                          : 'border-border/80 bg-background/60 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <Building2 className="h-3 w-3" aria-hidden="true" />
                      {b.branchName} · {b.city}
                    </button>
                  ))}
                </div>
              ) : null}

              {/* Responsive Date Selector */}
              {availableDates.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
                    Select Screening Date
                  </p>
                  <div
                    role="tablist"
                    aria-label="Screening date filter"
                    className="flex items-center gap-2 overflow-x-auto pb-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeSelectedDate === ''}
                      onClick={() => setSelectedDate('')}
                      className={cn(
                        'shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                        activeSelectedDate === ''
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border/80 bg-background/60 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      All Dates ({availableDates.length})
                    </button>
                    {availableDates.map((dateStr) => {
                      const label = formatReadableDateLabel(dateStr);
                      const isActive = activeSelectedDate === dateStr;
                      return (
                        <button
                          key={dateStr}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => setSelectedDate(isActive ? '' : dateStr)}
                          className={cn(
                            'shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                            isActive
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border/80 bg-background/60 text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {label.short}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {showtimesByDate.length === 0 ? (
                <div className="border-border/70 text-muted-foreground rounded-xl border border-dashed py-10 text-center text-sm">
                  {movie.status === 'COMING_SOON'
                    ? 'Showtimes have not opened yet for this upcoming release.'
                    : 'No published showtimes are currently scheduled for this selection.'}
                </div>
              ) : (
                <div className="space-y-6">
                  {showtimesByDate.map(([dateKey, entries]) => {
                    const label = formatReadableDateLabel(dateKey);
                    return (
                      <div key={dateKey} className="space-y-3">
                        <div className="flex items-center justify-between border-b pb-2">
                          <h3 className="text-sm font-semibold">{label.full}</h3>
                          <span className="text-muted-foreground font-mono text-xs">
                            {entries.length} {entries.length === 1 ? 'screening' : 'screenings'}
                          </span>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                          {entries.map((st) => (
                            <ShowtimeCard key={st.id} showtime={st} movieSlug={movie.slug} />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Cast & Crew */}
        {castList.length > 0 || crewList.length > 0 ? (
          <div className="grid gap-6 md:grid-cols-2">
            {castList.length > 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Cast</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {castList.map((member) => (
                    <div
                      key={member.id}
                      className="border-border/60 rounded-lg border px-3 py-2 text-sm"
                    >
                      <p className="font-medium">{member.personName}</p>
                      <p className="text-muted-foreground text-xs">
                        {member.roleType}
                        {member.characterName ? ` · ${member.characterName}` : ''}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : null}

            {crewList.length > 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Crew</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {crewList.map((member) => (
                    <div
                      key={member.id}
                      className="border-border/60 rounded-lg border px-3 py-2 text-sm"
                    >
                      <p className="font-medium">{member.personName}</p>
                      <p className="text-muted-foreground text-xs">{member.roleType}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : null}
          </div>
        ) : null}
      </main>
    </CustomerShell>
  );
}
