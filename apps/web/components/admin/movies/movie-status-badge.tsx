'use client';

import type {
  BranchMovieStatusValue,
  MovieStatusValue,
  ShowtimeStatusValue,
} from '@scenovix/shared';

import { Badge } from '@/components/ui/badge';

const MOVIE_STATUS_STYLES: Record<MovieStatusValue, string> = {
  DRAFT: 'border-zinc-700 bg-zinc-900 text-zinc-300',
  PUBLISHED: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  COMING_SOON: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  NOW_SHOWING: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  ENDED: 'border-zinc-600 bg-zinc-800/80 text-zinc-400',
  ARCHIVED: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
};

const SHOWTIME_STATUS_STYLES: Record<ShowtimeStatusValue, string> = {
  DRAFT: 'border-zinc-700 bg-zinc-900 text-zinc-300',
  SCHEDULED: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  PUBLISHED: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  ACTIVE: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  COMPLETED: 'border-zinc-600 bg-zinc-800/80 text-zinc-400',
  CANCELLED: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
};

const BRANCH_MOVIE_STATUS_STYLES: Record<BranchMovieStatusValue, string> = {
  DRAFT: 'border-zinc-700 bg-zinc-900 text-zinc-300',
  PUBLISHED: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  PAUSED: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  ENDED: 'border-zinc-600 bg-zinc-800/80 text-zinc-400',
};

export function MovieStatusBadge({ status }: { status: MovieStatusValue }) {
  return (
    <Badge variant="outline" className={MOVIE_STATUS_STYLES[status] ?? ''}>
      {status.replace(/_/g, ' ')}
    </Badge>
  );
}

export function ShowtimeStatusBadge({ status }: { status: ShowtimeStatusValue }) {
  return (
    <Badge variant="outline" className={SHOWTIME_STATUS_STYLES[status] ?? ''}>
      {status.replace(/_/g, ' ')}
    </Badge>
  );
}

export function BranchMovieStatusBadge({ status }: { status: BranchMovieStatusValue }) {
  return (
    <Badge variant="outline" className={BRANCH_MOVIE_STATUS_STYLES[status] ?? ''}>
      {status.replace(/_/g, ' ')}
    </Badge>
  );
}
