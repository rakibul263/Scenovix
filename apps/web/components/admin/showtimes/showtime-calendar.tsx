'use client';

import type { ShowtimeStatusValue } from '@scenovix/shared';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, MonitorPlay } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAdminBranches } from '@/hooks/use-admin';
import { useAdminCinemas, useAdminScreens } from '@/hooks/use-cinema-layouts';
import { useAdminMovies, useShowtimeCalendar } from '@/hooks/use-movies-showtimes';

import { MoviePoster } from '../movies/movie-poster';
import { ShowtimeStatusBadge } from '../movies/movie-status-badge';

function shiftDate(isoDate: string, deltaDays: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return date.toISOString().slice(0, 10);
}

export function ShowtimeCalendar() {
  const [view, setView] = useState<'day' | 'week' | 'month'>('week');
  const [anchorDate, setAnchorDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [branchId, setBranchId] = useState('');
  const [cinemaId, setCinemaId] = useState('');
  const [screenId, setScreenId] = useState('');
  const [movieId, setMovieId] = useState('');
  const [status, setStatus] = useState<ShowtimeStatusValue | ''>('');

  const branchesQuery = useAdminBranches({ limit: 100 });
  const cinemasQuery = useAdminCinemas({ limit: 100, branchId: branchId || undefined });
  const screensQuery = useAdminScreens({
    limit: 100,
    branchId: branchId || undefined,
    cinemaId: cinemaId || undefined,
  });
  const moviesQuery = useAdminMovies({ limit: 100 });

  const calendarQuery = useShowtimeCalendar({
    view,
    date: anchorDate,
    branchId,
    cinemaId,
    screenId,
    movieId,
    status,
  });

  const calendarItems = calendarQuery.data?.items;
  const groupedByDate = useMemo(() => {
    const map = new Map<string, NonNullable<typeof calendarItems>>();
    for (const item of calendarItems ?? []) {
      const key = item.localDate;
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [calendarItems]);

  const stepDays = view === 'day' ? 1 : view === 'week' ? 7 : 30;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="text-primary h-4 w-4" />
              Multi-Branch Showtime Schedule Calendar
            </CardTitle>
            <CardDescription>
              View day, week, and month screening blocks grouped in each branch&apos;s local
              timezone. Click any entry to open details or reschedule cleanly.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="border-border flex rounded-lg border p-0.5">
              {(['day', 'week', 'month'] as const).map((mode) => (
                <Button
                  key={mode}
                  type="button"
                  size="xs"
                  variant={view === mode ? 'default' : 'ghost'}
                  onClick={() => setView(mode)}
                >
                  {mode.toUpperCase()}
                </Button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="icon-xs"
                variant="outline"
                aria-label="Previous calendar period"
                onClick={() => setAnchorDate((d) => shiftDate(d, -stepDays))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Input
                type="date"
                aria-label="Calendar anchor date"
                value={anchorDate}
                onChange={(e) => setAnchorDate(e.target.value)}
                className="h-8 w-36 text-xs"
              />
              <Button
                type="button"
                size="icon-xs"
                variant="outline"
                aria-label="Next calendar period"
                onClick={() => setAnchorDate((d) => shiftDate(d, stepDays))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
            <select
              aria-label="Calendar branch filter"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                setCinemaId('');
                setScreenId('');
              }}
              className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
            >
              <option value="">All Branches</option>
              {(branchesQuery.data?.items ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Calendar cinema filter"
              value={cinemaId}
              onChange={(e) => {
                setCinemaId(e.target.value);
                setScreenId('');
              }}
              className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
            >
              <option value="">All Cinemas</option>
              {(cinemasQuery.data?.items ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Calendar screen filter"
              value={screenId}
              onChange={(e) => setScreenId(e.target.value)}
              className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
            >
              <option value="">All Screens</option>
              {(screensQuery.data?.items ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Calendar movie filter"
              value={movieId}
              onChange={(e) => setMovieId(e.target.value)}
              className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
            >
              <option value="">All Movies</option>
              {(moviesQuery.data?.items ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>

            <select
              aria-label="Calendar status filter"
              value={status}
              onChange={(e) => setStatus(e.target.value as ShowtimeStatusValue | '')}
              className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="PUBLISHED">Published</option>
              <option value="ACTIVE">Active</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {calendarQuery.isLoading ? (
        <Card>
          <CardContent className="text-muted-foreground py-12 text-center text-sm">
            Loading showtime calendar...
          </CardContent>
        </Card>
      ) : groupedByDate.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-12 text-center text-sm">
            No showtimes scheduled inside the selected {view} view window.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([dateKey, entries]) => (
            <Card key={dateKey}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="font-mono text-sm">{dateKey}</CardTitle>
                  <span className="text-muted-foreground text-xs">
                    {entries.length} screening(s)
                  </span>
                </div>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {entries.map((item) => (
                  <Link
                    key={item.id}
                    href={`/admin/showtimes/${item.id}`}
                    className="border-border/80 bg-background/70 hover:border-primary/60 flex gap-3 rounded-xl border p-3 transition-colors"
                  >
                    <MoviePoster
                      src={item.moviePosterUrl}
                      alt={item.movieTitle}
                      className="h-20 w-14 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-semibold">{item.movieTitle}</p>
                        <ShowtimeStatusBadge status={item.status} />
                      </div>
                      <p className="text-muted-foreground flex items-center gap-1 text-xs">
                        <MonitorPlay className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {item.branchName} · {item.screenName}
                        </span>
                      </p>
                      <p className="flex items-center gap-1 font-mono text-xs font-medium">
                        <Clock className="text-primary h-3.5 w-3.5 shrink-0" />
                        <span>
                          {item.localStartTime} – {item.localEndTime}
                        </span>
                      </p>
                      <p className="text-muted-foreground text-[11px]">
                        Layout v{item.layoutVersionNumber} ({item.layoutTotalCapacity} seats)
                      </p>
                    </div>
                  </Link>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
