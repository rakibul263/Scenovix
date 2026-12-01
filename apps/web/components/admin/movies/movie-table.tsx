'use client';

import type { AdminMovieSummaryDto, MovieStatusValue, PaginatedResponse } from '@scenovix/shared';
import { Archive, Building2, CheckCircle2, Edit3, Eye, Search, Send } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { useAdminGenres, useUpdateMovieStatus } from '@/hooks/use-movies-showtimes';

import { MoviePoster } from './movie-poster';
import { MovieStatusBadge } from './movie-status-badge';

function MovieRowStatusActions({ movie }: { movie: AdminMovieSummaryDto }) {
  const { toast } = useToast();
  const statusMutation = useUpdateMovieStatus(movie.id);

  const handleTransition = async (nextStatus: MovieStatusValue, label: string) => {
    try {
      await statusMutation.mutateAsync(nextStatus);
      toast({
        variant: 'success',
        title: `Movie ${label}`,
        description: `${movie.title} transitioned to ${nextStatus.replace(/_/g, ' ')}.`,
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Status update failed',
        description: error instanceof Error ? error.message : 'Unable to update movie status.',
      });
    }
  };

  return (
    <div className="flex items-center justify-end gap-1.5">
      <Button type="button" size="xs" variant="ghost" asChild>
        <Link href={`/admin/movies/${movie.id}`}>
          <Eye className="h-3.5 w-3.5" />
          View
        </Link>
      </Button>
      <Button type="button" size="xs" variant="outline" asChild>
        <Link href={`/admin/movies/${movie.id}/edit`}>
          <Edit3 className="h-3.5 w-3.5" />
          Edit
        </Link>
      </Button>
      <Button type="button" size="xs" variant="outline" asChild>
        <Link href={`/admin/movies/${movie.id}/branches`}>
          <Building2 className="h-3.5 w-3.5" />
          Branches
        </Link>
      </Button>
      {movie.status === 'DRAFT' ? (
        <Button
          type="button"
          size="xs"
          variant="secondary"
          disabled={statusMutation.isPending}
          onClick={() => void handleTransition('PUBLISHED', 'published')}
        >
          <Send className="h-3.5 w-3.5" />
          Publish
        </Button>
      ) : movie.status === 'PUBLISHED' ? (
        <Button
          type="button"
          size="xs"
          variant="secondary"
          disabled={statusMutation.isPending}
          onClick={() => void handleTransition('NOW_SHOWING', 'marked Now Showing')}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Now Showing
        </Button>
      ) : null}
      {movie.status !== 'ARCHIVED' ? (
        <Button
          type="button"
          size="xs"
          variant="ghost"
          disabled={statusMutation.isPending}
          onClick={() => void handleTransition('ARCHIVED', 'archived')}
        >
          <Archive className="h-3.5 w-3.5" />
          Archive
        </Button>
      ) : null}
    </div>
  );
}

export interface MovieTableFilterState {
  search: string;
  status: MovieStatusValue | '';
  genreId: string;
  language: string;
  releaseDateFrom: string;
  releaseDateTo: string;
  sortBy: 'title' | 'releaseDate' | 'durationMinutes' | 'status' | 'createdAt';
  sortOrder: 'asc' | 'desc';
  page: number;
}

export function MovieTable({
  data,
  isLoading,
  filters,
  onFiltersChange,
}: {
  data?: PaginatedResponse<AdminMovieSummaryDto>;
  isLoading: boolean;
  filters: MovieTableFilterState;
  onFiltersChange: (next: MovieTableFilterState) => void;
}) {
  const genresQuery = useAdminGenres({ limit: 100, status: 'active' });
  const genres = genresQuery.data?.items ?? [];
  const [searchDraft, setSearchDraft] = useState(filters.search);

  const items = data?.items ?? [];
  const meta = data?.meta ?? { page: 1, limit: 10, totalItems: 0, totalPages: 1 };

  return (
    <div className="space-y-4">
      <div className="bg-card/60 border-border/80 grid gap-3 rounded-xl border p-4 md:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 h-4 w-4" />
          <Input
            value={searchDraft}
            onChange={(e) => {
              const value = e.target.value;
              setSearchDraft(value);
              onFiltersChange({ ...filters, search: value, page: 1 });
            }}
            placeholder="Search movie title, slug, or director..."
            className="pl-8"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={filters.status}
          onChange={(e) =>
            onFiltersChange({
              ...filters,
              status: e.target.value as MovieStatusValue | '',
              page: 1,
            })
          }
          className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="PUBLISHED">Published</option>
          <option value="COMING_SOON">Coming Soon</option>
          <option value="NOW_SHOWING">Now Showing</option>
          <option value="ENDED">Ended</option>
          <option value="ARCHIVED">Archived</option>
        </select>

        <select
          aria-label="Filter by genre"
          value={filters.genreId}
          onChange={(e) => onFiltersChange({ ...filters, genreId: e.target.value, page: 1 })}
          className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
        >
          <option value="">All Genres</option>
          {genres.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>

        <Input
          aria-label="Filter by language"
          value={filters.language}
          onChange={(e) => onFiltersChange({ ...filters, language: e.target.value, page: 1 })}
          placeholder="Language (e.g. English)"
        />

        <div className="flex gap-2">
          <select
            aria-label="Sort movies"
            value={`${filters.sortBy}:${filters.sortOrder}`}
            onChange={(e) => {
              const [sortBy, sortOrder] = e.target.value.split(':') as [
                MovieTableFilterState['sortBy'],
                'asc' | 'desc',
              ];
              onFiltersChange({ ...filters, sortBy, sortOrder, page: 1 });
            }}
            className="border-input bg-background h-9 w-full rounded-md border px-2 text-sm"
          >
            <option value="createdAt:desc">Newest Created</option>
            <option value="releaseDate:desc">Release Date (Newest)</option>
            <option value="title:asc">Title (A–Z)</option>
            <option value="durationMinutes:desc">Duration (Longest)</option>
            <option value="status:asc">Status</option>
          </select>
        </div>
      </div>

      <div className="border-border/80 bg-card/50 overflow-hidden rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">Poster</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Duration</TableHead>
              <TableHead>Release Date</TableHead>
              <TableHead>Genres</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Branches</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-muted-foreground py-10 text-center text-sm">
                  {isLoading ? 'Loading movies...' : 'No movies found matching current criteria.'}
                </TableCell>
              </TableRow>
            ) : (
              items.map((movie) => (
                <TableRow key={movie.id}>
                  <TableCell>
                    <MoviePoster
                      src={movie.posterUrl}
                      alt={movie.title}
                      className="h-14 w-10 shrink-0"
                    />
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/admin/movies/${movie.id}`}
                      className="hover:text-primary font-semibold transition-colors"
                    >
                      {movie.title}
                    </Link>
                    <p className="text-muted-foreground text-xs">
                      {movie.language}
                      {movie.ageRating ? ` · ${movie.ageRating}` : ''}
                    </p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{movie.durationMinutes} min</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {movie.releaseDate ?? <span className="text-muted-foreground">TBD</span>}
                  </TableCell>
                  <TableCell>
                    <div className="flex max-w-44 flex-wrap gap-1">
                      {movie.genres.length > 0 ? (
                        movie.genres.map((g) => (
                          <Badge key={g.id} variant="secondary" className="text-[10px]">
                            {g.name}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-muted-foreground text-xs">Unassigned</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <MovieStatusBadge status={movie.status} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="font-medium">{movie.assignedBranchCount}</span> branch(es)
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                    {new Date(movie.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <MovieRowStatusActions movie={movie} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-xs">
        <p className="text-muted-foreground">
          Showing page {meta.page} of {meta.totalPages} ({meta.totalItems} total movies)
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
