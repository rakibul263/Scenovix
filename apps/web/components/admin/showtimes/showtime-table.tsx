'use client';

import {
  type AdminShowtimeSummaryDto,
  formatMoney,
  type PaginatedResponse,
  type ShowtimeStatusValue,
} from '@scenovix/shared';
import { CheckCircle2, Edit3, Eye, XCircle } from 'lucide-react';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { useAdminBranches } from '@/hooks/use-admin';
import { useAdminCinemas } from '@/hooks/use-cinema-layouts';
import { useAdminMovies, useUpdateShowtimeStatus } from '@/hooks/use-movies-showtimes';

import { ShowtimeStatusBadge } from '../movies/movie-status-badge';

function ShowtimeRowActions({ showtime }: { showtime: AdminShowtimeSummaryDto }) {
  const { toast } = useToast();
  const statusMutation = useUpdateShowtimeStatus(showtime.id);

  const handleStatus = async (status: ShowtimeStatusValue) => {
    try {
      await statusMutation.mutateAsync({
        status,
        cancellationReason:
          status === 'CANCELLED' ? 'Cancelled via Showtimes directory' : undefined,
      });
      toast({
        variant: 'success',
        title: `Showtime ${status.toLowerCase()}`,
        description: `${showtime.movieTitle} at ${showtime.localStartTime} updated.`,
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Status change failed',
        description: error instanceof Error ? error.message : 'Unable to update showtime.',
      });
    }
  };

  return (
    <div className="flex items-center justify-end gap-1.5">
      <Button type="button" size="xs" variant="ghost" asChild>
        <Link href={`/admin/showtimes/${showtime.id}`}>
          <Eye className="h-3.5 w-3.5" />
          View
        </Link>
      </Button>
      {showtime.status !== 'CANCELLED' && showtime.status !== 'COMPLETED' ? (
        <Button type="button" size="xs" variant="outline" asChild>
          <Link href={`/admin/showtimes/${showtime.id}/edit`}>
            <Edit3 className="h-3.5 w-3.5" />
            Edit
          </Link>
        </Button>
      ) : null}
      {(showtime.status === 'DRAFT' || showtime.status === 'SCHEDULED') && (
        <Button
          type="button"
          size="xs"
          variant="secondary"
          disabled={statusMutation.isPending}
          onClick={() => void handleStatus('PUBLISHED')}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Publish
        </Button>
      )}
      {showtime.status !== 'CANCELLED' && showtime.status !== 'COMPLETED' ? (
        <Button
          type="button"
          size="xs"
          variant="ghost"
          disabled={statusMutation.isPending}
          onClick={() => void handleStatus('CANCELLED')}
        >
          <XCircle className="h-3.5 w-3.5" />
          Cancel
        </Button>
      ) : null}
    </div>
  );
}

export interface ShowtimeFilterState {
  branchId: string;
  cinemaId: string;
  movieId: string;
  status: ShowtimeStatusValue | '';
  page: number;
}

export function ShowtimeTable({
  data,
  isLoading,
  filters,
  onFiltersChange,
}: {
  data?: PaginatedResponse<AdminShowtimeSummaryDto>;
  isLoading: boolean;
  filters: ShowtimeFilterState;
  onFiltersChange: (next: ShowtimeFilterState) => void;
}) {
  const branchesQuery = useAdminBranches({ limit: 100 });
  const cinemasQuery = useAdminCinemas({
    limit: 100,
    branchId: filters.branchId || undefined,
  });
  const moviesQuery = useAdminMovies({ limit: 100 });

  const items = data?.items ?? [];
  const meta = data?.meta ?? { page: 1, limit: 20, totalItems: 0, totalPages: 1 };

  return (
    <div className="space-y-4">
      <div className="bg-card/60 border-border/80 grid gap-3 rounded-xl border p-4 md:grid-cols-2 lg:grid-cols-4">
        <select
          aria-label="Filter showtimes by branch"
          value={filters.branchId}
          onChange={(e) =>
            onFiltersChange({ ...filters, branchId: e.target.value, cinemaId: '', page: 1 })
          }
          className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
        >
          <option value="">All Branches</option>
          {(branchesQuery.data?.items ?? []).map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.code})
            </option>
          ))}
        </select>

        <select
          aria-label="Filter showtimes by cinema"
          value={filters.cinemaId}
          onChange={(e) => onFiltersChange({ ...filters, cinemaId: e.target.value, page: 1 })}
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
          aria-label="Filter showtimes by movie"
          value={filters.movieId}
          onChange={(e) => onFiltersChange({ ...filters, movieId: e.target.value, page: 1 })}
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
          aria-label="Filter showtimes by status"
          value={filters.status}
          onChange={(e) =>
            onFiltersChange({
              ...filters,
              status: e.target.value as ShowtimeStatusValue | '',
              page: 1,
            })
          }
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

      <div className="border-border/80 bg-card/50 overflow-hidden rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Movie</TableHead>
              <TableHead>Branch / Cinema / Screen</TableHead>
              <TableHead>Local Schedule</TableHead>
              <TableHead>Layout Version</TableHead>
              <TableHead>Pricing</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-muted-foreground py-10 text-center text-sm">
                  {isLoading ? 'Loading showtimes...' : 'No showtimes match your selected filters.'}
                </TableCell>
              </TableRow>
            ) : (
              items.map((st) => (
                <TableRow key={st.id}>
                  <TableCell>
                    <Link
                      href={`/admin/showtimes/${st.id}`}
                      className="hover:text-primary font-semibold transition-colors"
                    >
                      {st.movieTitle}
                    </Link>
                    <p className="text-muted-foreground text-xs">
                      {st.language} · {st.movieDurationMinutes} min
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{st.branchName}</p>
                    <p className="text-muted-foreground text-xs">
                      {st.cinemaName} · {st.screenName}
                    </p>
                  </TableCell>
                  <TableCell>
                    <p className="font-mono text-xs font-semibold">
                      {st.localDate} · {st.localStartTime} – {st.localEndTime}
                    </p>
                    <p className="text-muted-foreground text-[11px]">
                      {st.branchTimezone} (+{st.turnaroundMinutes}m buffer)
                    </p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-[11px]">
                      v{st.layoutVersionNumber} · {st.layoutTotalCapacity} seats
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    {st.basePrice ? (
                      <span className="font-mono font-medium tabular-nums">
                        {formatMoney(st.basePrice, st.pricingCurrency)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Default rules</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <ShowtimeStatusBadge status={st.status} />
                  </TableCell>
                  <TableCell>
                    <ShowtimeRowActions showtime={st} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-xs">
        <p className="text-muted-foreground">
          Page {meta.page} of {meta.totalPages} ({meta.totalItems} showtimes)
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={meta.page <= 1}
            onClick={() => onFiltersChange({ ...filters, page: meta.page - 1 })}
          >
            Previous
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={meta.page >= meta.totalPages}
            onClick={() => onFiltersChange({ ...filters, page: meta.page + 1 })}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
