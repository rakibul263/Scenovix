'use client';

import type { PublicMovieSummaryDto } from '@scenovix/shared';
import { Building2, CalendarClock, Clock, Globe2 } from 'lucide-react';
import Link from 'next/link';

import { MoviePoster } from '@/components/admin/movies/movie-poster';
import { MovieStatusBadge } from '@/components/admin/movies/movie-status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function MovieCard({
  movie,
  selectedBranchId,
}: {
  movie: PublicMovieSummaryDto;
  selectedBranchId?: string;
}) {
  const branchQuery = selectedBranchId ? `?branch=${encodeURIComponent(selectedBranchId)}` : '';
  const detailsHref = `/movies/${movie.slug}${branchQuery}`;
  const showtimesHref = `/movies/${movie.slug}${branchQuery}#showtimes`;
  const hasBookableShowtimes = movie.upcomingShowtimeCount > 0 && movie.status !== 'COMING_SOON';

  return (
    <article className="group bg-card flex h-full flex-col overflow-hidden rounded-xl border border-white/[0.08] transition-[border-color,background-color] duration-200 hover:border-white/20 hover:bg-[#13131b]">
      <Link
        href={detailsHref}
        className="focus-visible:ring-ring relative block overflow-hidden focus-visible:ring-2 focus-visible:outline-none"
      >
        <MoviePoster
          src={movie.posterUrl}
          alt={`${movie.title} poster`}
          className="aspect-[2/3] w-full rounded-none border-0 border-b border-white/[0.07] transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/70 to-transparent" />
        <div className="absolute top-3 left-3">
          <MovieStatusBadge status={movie.status} />
        </div>
        {movie.ageRating ? (
          <div className="absolute top-3 right-3 rounded border border-white/15 bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-200 backdrop-blur-sm">
            {movie.ageRating}
          </div>
        ) : null}
      </Link>

      <div className="flex flex-1 flex-col justify-between gap-4 p-4">
        <div className="space-y-2.5">
          <h3 className="line-clamp-2 text-base font-semibold tracking-tight text-white">
            <Link
              href={detailsHref}
              className="hover:text-primary focus-visible:ring-ring rounded transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              {movie.title}
            </Link>
          </h3>

          <div className="text-muted-foreground flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {movie.durationMinutes} min
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
              {movie.language}
            </span>
          </div>

          {movie.genres.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {movie.genres.slice(0, 3).map((genre) => (
                <Badge key={genre.id} variant="secondary" className="text-[11px] font-normal">
                  {genre.name}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>

        <div className="space-y-3">
          <div className="text-muted-foreground flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              {movie.availableBranchCount}{' '}
              {movie.availableBranchCount === 1 ? 'branch' : 'branches'}
            </span>
            <span>{movie.releaseDate ?? 'Release TBD'}</span>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" className="flex-1" asChild>
              <Link href={detailsHref}>Details</Link>
            </Button>
            {hasBookableShowtimes ? (
              <Button type="button" size="sm" className="flex-1" asChild>
                <Link href={showtimesHref}>
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  Showtimes
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}
