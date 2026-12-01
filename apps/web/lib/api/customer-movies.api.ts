import type {
  PaginatedResponse,
  PublicMovieDetailDto,
  PublicMovieSummaryDto,
} from '@scenovix/shared';

import { apiRequest } from '@/lib/api-client';

export type MovieSortOption = 'release_desc' | 'release_asc' | 'title_asc' | 'title_desc';

export interface CustomerMoviesQuery {
  page?: number;
  limit?: number;
  search?: string;
  genreId?: string;
  genreSlug?: string;
  language?: string;
  branchId?: string;
  status?: 'PUBLISHED' | 'COMING_SOON' | 'NOW_SHOWING' | '';
  sort?: MovieSortOption;
}

function buildMoviesQueryString(params: CustomerMoviesQuery): string {
  const sp = new URLSearchParams();
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.search?.trim()) sp.set('search', params.search.trim());
  if (params.genreId?.trim()) sp.set('genreId', params.genreId.trim());
  if (params.genreSlug?.trim()) sp.set('genreSlug', params.genreSlug.trim());
  if (params.language?.trim()) sp.set('language', params.language.trim());
  if (params.branchId?.trim()) sp.set('branchId', params.branchId.trim());
  if (params.status) sp.set('status', params.status);
  if (params.sort) sp.set('sort', params.sort);
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export function listPublicGenres(signal?: AbortSignal) {
  return apiRequest<Array<{ id: string; name: string; slug: string }>>('/public/genres', {
    signal,
  });
}

export function listPublicMovies(
  params: CustomerMoviesQuery = {},
  endpoint:
    | '/public/movies'
    | '/public/movies/now-showing'
    | '/public/movies/coming-soon' = '/public/movies',
  signal?: AbortSignal,
) {
  return apiRequest<PaginatedResponse<PublicMovieSummaryDto>>(
    `${endpoint}${buildMoviesQueryString(params)}`,
    { signal },
  );
}

export function getPublicMovieBySlug(slug: string, signal?: AbortSignal) {
  return apiRequest<PublicMovieDetailDto>(`/public/movies/${encodeURIComponent(slug)}`, {
    signal,
  });
}
