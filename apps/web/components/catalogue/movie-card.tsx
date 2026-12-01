'use client';

import type { PublicMovieSummaryDto } from '@scenovix/shared';
import { motion, useReducedMotion } from 'framer-motion';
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
  const prefersReducedMotion = useReducedMotion();
  const branchQuery = selectedBranchId ? `?branch=${encodeURIComponent(selectedBranchId)}` : '';
  const detailsHref = `/movies/${movie.slug}${branchQuery}`;
  const showtimesHref = `/movies/${movie.slug}${branchQuery}#showtimes`;
  const hasBookableShowtimes = movie.upcomingShowtimeCount > 0 && movie.status !== 'COMING_SOON';

  return (
    <motion.article
      whileHover={prefersReducedMotion ? undefined : { y: -4 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="border-border/80 bg-card/75 hover:border-primary/60 flex h-full flex-col overflow-hidden rounded-xl border transition-colors"
    >
      <Link
        href={detailsHref}
        className="focus-visible:ring-ring relative block focus-visible:ring-2 focus-visible:outline-none"
      >
        <MoviePoster
          src={movie.posterUrl}
          alt={`${movie.title} poster`}
          className="aspect-[2/3] w-full rounded-none border-0 border-b"
        />
        <div className="absolute top-2.5 left-2.5">
          <MovieStatusBadge status={movie.status} />
        </div>
        {movie.ageRating ? (
          <div className="bg-background/90 border-border/80 absolute top-2.5 right-2.5 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold">
            {movie.ageRating}
          </div>
        ) : null}
      </Link>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-2">
          <h3 className="line-clamp-2 text-base font-bold tracking-tight">
            <Link
              href={detailsHref}
              className="hover:text-primary focus-visible:ring-ring rounded focus-visible:ring-2 focus-visible:outline-none"
            >
              {movie.title}
            </Link>
          </h3>

          <div className="text-muted-foreground flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {movie.durationMinutes} min
            </span>
            <span className="inline-flex items-center gap-1">
              <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
              {movie.language}
            </span>
          </div>

          {movie.genres.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {movie.genres.slice(0, 3).map((genre) => (
                <Badge key={genre.id} variant="secondary" className="text-[10px]">
                  {genre.name}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>

        <div className="space-y-3">
          <div className="border-border/60 text-muted-foreground flex items-center justify-between border-t pt-2.5 text-xs">
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              {movie.availableBranchCount}{' '}
              {movie.availableBranchCount === 1 ? 'branch' : 'branches'}
            </span>
            <span>{movie.releaseDate ?? 'Release TBD'}</span>
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" size="xs" variant="outline" className="flex-1" asChild>
              <Link href={detailsHref}>View Details</Link>
            </Button>
            {hasBookableShowtimes ? (
              <Button type="button" size="xs" className="flex-1" asChild>
                <Link href={showtimesHref}>
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  Showtimes
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </motion.article>
  );
}
