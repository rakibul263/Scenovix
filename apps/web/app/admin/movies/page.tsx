'use client';

import { Plus, Tag } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import { MovieTable, type MovieTableFilterState } from '@/components/admin/movies/movie-table';
import { Button } from '@/components/ui/button';
import { useAdminMovies } from '@/hooks/use-movies-showtimes';

export default function AdminMoviesPage() {
  const [filters, setFilters] = useState<MovieTableFilterState>({
    search: '',
    status: '',
    genreId: '',
    language: '',
    releaseDateFrom: '',
    releaseDateTo: '',
    sortBy: 'createdAt',
    sortOrder: 'desc',
    page: 1,
  });

  const moviesQuery = useAdminMovies({
    page: filters.page,
    limit: 10,
    search: filters.search,
    status: filters.status,
    genreId: filters.genreId,
    language: filters.language,
    releaseDateFrom: filters.releaseDateFrom,
    releaseDateTo: filters.releaseDateTo,
    sortBy: filters.sortBy,
    sortOrder: filters.sortOrder,
  });

  return (
    <AdminShell
      title="Movie Catalogue"
      subtitle="Manage movies, metadata, media assets, publication states, and regional branch availability."
      actions={
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/admin/genres">
              <Tag className="h-4 w-4" />
              Manage Genres
            </Link>
          </Button>
          <Button type="button" size="sm" asChild>
            <Link href="/admin/movies/new">
              <Plus className="h-4 w-4" />
              Add Movie
            </Link>
          </Button>
        </div>
      }
    >
      <MovieTable
        data={moviesQuery.data}
        isLoading={moviesQuery.isLoading}
        filters={filters}
        onFiltersChange={setFilters}
      />
    </AdminShell>
  );
}
