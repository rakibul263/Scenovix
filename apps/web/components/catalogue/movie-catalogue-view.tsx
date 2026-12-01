'use client';

import { RefreshCw, Search, SlidersHorizontal } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

import { CustomerShell } from '@/components/customer/customer-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useCustomerGenres, useCustomerMovies } from '@/hooks/use-customer-experience';
import type { MovieSortOption } from '@/lib/api/customer-movies.api';
import { useBranchPreference } from '@/providers/branch-preference-provider';

import { MovieCard } from './movie-card';

interface MovieCatalogueViewProps {
  heading: string;
  subheading: string;
  endpoint?: '/public/movies' | '/public/movies/now-showing' | '/public/movies/coming-soon';
  defaultStatus?: 'PUBLISHED' | 'COMING_SOON' | 'NOW_SHOWING' | '';
  showStatusFilter?: boolean;
}

function MovieCatalogueContent({
  heading,
  subheading,
  endpoint = '/public/movies',
  defaultStatus = '',
  showStatusFilter = true,
}: MovieCatalogueViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { branches, selectedBranchId } = useBranchPreference();

  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const [genreId, setGenreId] = useState(() => searchParams.get('genre') ?? '');
  const [language, setLanguage] = useState(() => searchParams.get('lang') ?? '');
  const [branchId, setBranchId] = useState(
    () => searchParams.get('branch') ?? selectedBranchId ?? '',
  );
  const [status, setStatus] = useState<'PUBLISHED' | 'COMING_SOON' | 'NOW_SHOWING' | ''>(() => {
    const paramStatus = searchParams.get('status');
    if (
      paramStatus === 'PUBLISHED' ||
      paramStatus === 'COMING_SOON' ||
      paramStatus === 'NOW_SHOWING'
    ) {
      return paramStatus;
    }
    return defaultStatus;
  });
  const [sort, setSort] = useState<MovieSortOption>(() => {
    const paramSort = searchParams.get('sort');
    if (
      paramSort === 'release_desc' ||
      paramSort === 'release_asc' ||
      paramSort === 'title_asc' ||
      paramSort === 'title_desc'
    ) {
      return paramSort;
    }
    return defaultStatus === 'COMING_SOON' ? 'release_asc' : 'release_desc';
  });
  const [page, setPage] = useState(() => {
    const raw = Number(searchParams.get('page') ?? '1');
    return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 1;
  });

  // Sync URL query params for shareable search/filter state.
  useEffect(() => {
    const nextParams = new URLSearchParams();
    if (search.trim()) nextParams.set('q', search.trim());
    if (genreId) nextParams.set('genre', genreId);
    if (language.trim()) nextParams.set('lang', language.trim());
    if (branchId) nextParams.set('branch', branchId);
    if (showStatusFilter && status) nextParams.set('status', status);
    if (sort !== 'release_desc') nextParams.set('sort', sort);
    if (page > 1) nextParams.set('page', String(page));

    const qs = nextParams.toString();
    const current = searchParams.toString();
    if (qs !== current) {
      router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
    }
  }, [
    branchId,
    genreId,
    language,
    page,
    pathname,
    router,
    search,
    searchParams,
    showStatusFilter,
    sort,
    status,
  ]);

  const genresQuery = useCustomerGenres();
  const moviesQuery = useCustomerMovies(
    {
      page,
      limit: 12,
      search,
      genreId,
      language,
      branchId,
      status,
      sort,
    },
    endpoint,
  );

  const items = moviesQuery.data?.items ?? [];
  const meta = moviesQuery.data?.meta ?? { page: 1, limit: 12, totalItems: 0, totalPages: 1 };
  const hasActiveFilters = Boolean(
    search || genreId || language || branchId || (showStatusFilter && status),
  );

  function handleResetFilters() {
    setSearch('');
    setGenreId('');
    setLanguage('');
    setBranchId('');
    setStatus(defaultStatus);
    setSort(defaultStatus === 'COMING_SOON' ? 'release_asc' : 'release_desc');
    setPage(1);
  }

  return (
    <CustomerShell>
      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{heading}</h1>
            <p className="text-muted-foreground text-sm">{subheading}</p>
          </div>
          {hasActiveFilters ? (
            <Button type="button" variant="ghost" size="sm" onClick={handleResetFilters}>
              Clear filters
            </Button>
          ) : null}
        </div>

        <section
          aria-label="Catalogue search and filters"
          className="bg-card/60 border-border/80 grid gap-3 rounded-xl border p-4 md:grid-cols-2 lg:grid-cols-6"
        >
          <div className="relative lg:col-span-2">
            <Search
              className="text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 h-4 w-4"
              aria-hidden="true"
            />
            <Input
              aria-label="Search movies"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search movies by title or director..."
              className="pl-8"
            />
          </div>

          <select
            aria-label="Filter public movies by genre"
            value={genreId}
            onChange={(e) => {
              setGenreId(e.target.value);
              setPage(1);
            }}
            className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
          >
            <option value="">All Genres</option>
            {(genresQuery.data ?? []).map((genre) => (
              <option key={genre.id} value={genre.id}>
                {genre.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter public movies by branch"
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setPage(1);
            }}
            className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
          >
            <option value="">All Branches</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name} ({branch.city})
              </option>
            ))}
          </select>

          {showStatusFilter ? (
            <select
              aria-label="Filter public movies by release status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as 'PUBLISHED' | 'COMING_SOON' | 'NOW_SHOWING' | '');
                setPage(1);
              }}
              className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
            >
              <option value="">All Released</option>
              <option value="NOW_SHOWING">Now Showing</option>
              <option value="COMING_SOON">Coming Soon</option>
              <option value="PUBLISHED">Published</option>
            </select>
          ) : (
            <Input
              aria-label="Filter public movies by language"
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value);
                setPage(1);
              }}
              placeholder="Language (e.g. English)"
            />
          )}

          <select
            aria-label="Sort public movies"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as MovieSortOption);
              setPage(1);
            }}
            className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
          >
            <option value="release_desc">Sort: Latest Release</option>
            <option value="release_asc">Sort: Earliest Release</option>
            <option value="title_asc">Sort: Title (A–Z)</option>
            <option value="title_desc">Sort: Title (Z–A)</option>
          </select>
        </section>

        {moviesQuery.isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="bg-muted/60 aspect-[2/3] animate-pulse rounded-xl" />
            ))}
          </div>
        ) : moviesQuery.isError ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
              <p className="text-base font-semibold">Unable to load movies</p>
              <p className="text-muted-foreground max-w-md text-sm">
                There was a problem loading the cinema catalogue. Please check your connection and
                try again.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void moviesQuery.refetch()}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : items.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
              <SlidersHorizontal className="text-muted-foreground h-8 w-8" aria-hidden="true" />
              <p className="text-base font-semibold">No movies found</p>
              <p className="text-muted-foreground max-w-md text-sm">
                No published movies matched your active search and branch filters.
              </p>
              {hasActiveFilters ? (
                <Button type="button" variant="outline" size="sm" onClick={handleResetFilters}>
                  Reset Filters
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((movie) => (
              <MovieCard key={movie.id} movie={movie} selectedBranchId={branchId || undefined} />
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-xs">
          <p className="text-muted-foreground">
            Page {meta.page} of {meta.totalPages} ({meta.totalItems}{' '}
            {meta.totalItems === 1 ? 'title' : 'titles'})
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={meta.page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={meta.page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </main>
    </CustomerShell>
  );
}

export function MovieCatalogueView(props: MovieCatalogueViewProps) {
  return (
    <Suspense
      fallback={
        <CustomerShell>
          <main className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="bg-muted/60 aspect-[2/3] animate-pulse rounded-xl" />
              ))}
            </div>
          </main>
        </CustomerShell>
      }
    >
      <MovieCatalogueContent {...props} />
    </Suspense>
  );
}
