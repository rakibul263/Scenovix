'use client';

import type {
  AdminMovieDetailDto,
  AdminMovieSummaryDto,
  AdminShowtimeDetailDto,
  AdminShowtimeSummaryDto,
  CreateGenreInput,
  CreateMovieInput,
  CreateShowtimeInput,
  GenreDto,
  MovieBranchAssignmentDto,
  MovieStatusValue,
  PaginatedResponse,
  PublicBranchSummaryDto,
  PublicMovieDetailDto,
  PublicMovieSummaryDto,
  PublicShowtimeDto,
  ShowtimeAvailabilityCheckDto,
  ShowtimeStatusValue,
  UpdateGenreInput,
  UpdateMovieBranchesInput,
  UpdateMovieInput,
  UpdateShowtimeInput,
  UploadedMovieMediaDto,
} from '@scenovix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiRequest } from '@/lib/api-client';
import { useAuth } from '@/providers/auth-provider';

function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export const phase6QueryKeys = {
  genres: (params: Record<string, unknown>) => ['admin', 'genres', params] as const,
  movies: (params: Record<string, unknown>) => ['admin', 'movies', params] as const,
  movie: (movieId: string) => ['admin', 'movies', movieId] as const,
  movieBranches: (movieId: string) => ['admin', 'movie-branches', movieId] as const,
  showtimes: (params: Record<string, unknown>) => ['admin', 'showtimes', params] as const,
  showtime: (showtimeId: string) => ['admin', 'showtimes', showtimeId] as const,
  showtimeAvailability: (params: Record<string, unknown>) =>
    ['admin', 'showtime-availability', params] as const,
  showtimeCalendar: (params: Record<string, unknown>) =>
    ['admin', 'showtime-calendar', params] as const,
  publicGenres: ['public', 'genres'] as const,
  publicBranches: ['public', 'branches'] as const,
  publicMovies: (params: Record<string, unknown>) => ['public', 'movies', params] as const,
  publicNowShowing: (params: Record<string, unknown>) =>
    ['public', 'movies', 'now-showing', params] as const,
  publicComingSoon: (params: Record<string, unknown>) =>
    ['public', 'movies', 'coming-soon', params] as const,
  publicMovieSlug: (slug: string) => ['public', 'movie', slug] as const,
  publicShowtimes: (params: Record<string, unknown>) => ['public', 'showtimes', params] as const,
};

// -------------------- GENRES --------------------

export interface ListGenresParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: 'all' | 'active' | 'archived';
}

export function useAdminGenres(params: ListGenresParams = { limit: 100 }) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: phase6QueryKeys.genres(params as Record<string, unknown>),
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<PaginatedResponse<GenreDto>>(
        `/admin/genres${buildQuery({
          page: params.page ?? 1,
          limit: params.limit ?? 100,
          search: params.search,
          status: params.status,
        })}`,
        { accessToken },
      ),
  });
}

export function useCreateGenre() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateGenreInput) =>
      apiRequest<GenreDto>('/admin/genres', {
        method: 'POST',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'genres'] });
    },
  });
}

export function useUpdateGenre(genreId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateGenreInput) =>
      apiRequest<GenreDto>(`/admin/genres/${genreId}`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'genres'] });
    },
  });
}

export function useUpdateGenreStatus(genreId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (isActive: boolean) =>
      apiRequest<GenreDto>(`/admin/genres/${genreId}/status`, {
        method: 'PATCH',
        accessToken,
        body: { isActive },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'genres'] });
    },
  });
}

// -------------------- MOVIES --------------------

export interface ListMoviesParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: MovieStatusValue | '';
  genreId?: string;
  language?: string;
  releaseDateFrom?: string;
  releaseDateTo?: string;
  sortBy?: 'title' | 'releaseDate' | 'durationMinutes' | 'status' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export function useAdminMovies(params: ListMoviesParams = {}) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: phase6QueryKeys.movies(params as Record<string, unknown>),
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<PaginatedResponse<AdminMovieSummaryDto>>(
        `/admin/movies${buildQuery({
          page: params.page ?? 1,
          limit: params.limit ?? 10,
          search: params.search,
          status: params.status || undefined,
          genreId: params.genreId || undefined,
          language: params.language || undefined,
          releaseDateFrom: params.releaseDateFrom || undefined,
          releaseDateTo: params.releaseDateTo || undefined,
          sortBy: params.sortBy,
          sortOrder: params.sortOrder,
        })}`,
        { accessToken },
      ),
  });
}

export function useAdminMovie(movieId: string) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: phase6QueryKeys.movie(movieId),
    enabled: Boolean(accessToken && movieId),
    queryFn: () => apiRequest<AdminMovieDetailDto>(`/admin/movies/${movieId}`, { accessToken }),
  });
}

export function useCreateMovie() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateMovieInput) =>
      apiRequest<AdminMovieDetailDto>('/admin/movies', {
        method: 'POST',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'movies'] });
    },
  });
}

export function useUpdateMovie(movieId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateMovieInput) =>
      apiRequest<AdminMovieDetailDto>(`/admin/movies/${movieId}`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'movies'] }),
        queryClient.invalidateQueries({ queryKey: phase6QueryKeys.movie(movieId) }),
      ]);
    },
  });
}

export function useUpdateMovieStatus(movieId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (status: MovieStatusValue) =>
      apiRequest<AdminMovieDetailDto>(`/admin/movies/${movieId}/status`, {
        method: 'PATCH',
        accessToken,
        body: { status },
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'movies'] }),
        queryClient.invalidateQueries({ queryKey: phase6QueryKeys.movie(movieId) }),
      ]);
    },
  });
}

export function useUploadMovieMedia() {
  const { accessToken } = useAuth();
  return useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      return apiRequest<UploadedMovieMediaDto>('/admin/movies/media/upload', {
        method: 'POST',
        accessToken,
        body: formData,
      });
    },
  });
}

// -------------------- BRANCH AVAILABILITY --------------------

export interface MovieBranchesOverviewResponse {
  movieId: string;
  movieTitle: string;
  branches: Array<{
    branchId: string;
    branchName: string;
    branchCode: string;
    branchLifecycleStatus: string;
    timezone: string;
    currency: string;
    assigned: boolean;
    assignment: MovieBranchAssignmentDto | null;
    showtimeCount: number;
    upcomingShowtimeCount: number;
  }>;
}

export function useMovieBranches(movieId: string) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: phase6QueryKeys.movieBranches(movieId),
    enabled: Boolean(accessToken && movieId),
    queryFn: () =>
      apiRequest<MovieBranchesOverviewResponse>(`/admin/movies/${movieId}/branches`, {
        accessToken,
      }),
  });
}

export function useUpdateMovieBranches(movieId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateMovieBranchesInput) =>
      apiRequest<MovieBranchesOverviewResponse>(`/admin/movies/${movieId}/branches`, {
        method: 'PUT',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: phase6QueryKeys.movieBranches(movieId) }),
        queryClient.invalidateQueries({ queryKey: phase6QueryKeys.movie(movieId) }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'movies'] }),
      ]);
    },
  });
}

// -------------------- SHOWTIMES --------------------

export interface ListShowtimesParams {
  page?: number;
  limit?: number;
  branchId?: string;
  cinemaId?: string;
  screenId?: string;
  movieId?: string;
  status?: ShowtimeStatusValue | '';
  from?: string;
  to?: string;
  sortOrder?: 'asc' | 'desc';
}

export function useAdminShowtimes(params: ListShowtimesParams = {}) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: phase6QueryKeys.showtimes(params as Record<string, unknown>),
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<PaginatedResponse<AdminShowtimeSummaryDto>>(
        `/admin/showtimes${buildQuery({
          page: params.page ?? 1,
          limit: params.limit ?? 20,
          branchId: params.branchId || undefined,
          cinemaId: params.cinemaId || undefined,
          screenId: params.screenId || undefined,
          movieId: params.movieId || undefined,
          status: params.status || undefined,
          from: params.from || undefined,
          to: params.to || undefined,
          sortOrder: params.sortOrder,
        })}`,
        { accessToken },
      ),
  });
}

export function useAdminShowtime(showtimeId: string) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: phase6QueryKeys.showtime(showtimeId),
    enabled: Boolean(accessToken && showtimeId),
    queryFn: () =>
      apiRequest<AdminShowtimeDetailDto>(`/admin/showtimes/${showtimeId}`, { accessToken }),
  });
}

export interface AvailabilityParams {
  movieId?: string;
  branchId?: string;
  screenId?: string;
  localDate?: string;
  localStartTime?: string;
  turnaroundMinutes?: number;
  excludeShowtimeId?: string;
}

export function useShowtimeAvailability(params: AvailabilityParams) {
  const { accessToken } = useAuth();
  const ready = Boolean(accessToken && params.movieId && params.branchId && params.screenId);
  return useQuery({
    queryKey: phase6QueryKeys.showtimeAvailability(params as Record<string, unknown>),
    enabled: ready,
    queryFn: () =>
      apiRequest<ShowtimeAvailabilityCheckDto>(
        `/admin/showtimes/availability${buildQuery({
          movieId: params.movieId,
          branchId: params.branchId,
          screenId: params.screenId,
          localDate: params.localDate || undefined,
          localStartTime: params.localStartTime || undefined,
          turnaroundMinutes: params.turnaroundMinutes,
          excludeShowtimeId: params.excludeShowtimeId || undefined,
        })}`,
        { accessToken },
      ),
  });
}

export function useCreateShowtime() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateShowtimeInput) =>
      apiRequest<AdminShowtimeDetailDto>('/admin/showtimes', {
        method: 'POST',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'showtimes'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'showtime-calendar'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'showtime-availability'] }),
      ]);
    },
  });
}

export function useUpdateShowtime(showtimeId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateShowtimeInput) =>
      apiRequest<AdminShowtimeDetailDto>(`/admin/showtimes/${showtimeId}`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'showtimes'] }),
        queryClient.invalidateQueries({ queryKey: phase6QueryKeys.showtime(showtimeId) }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'showtime-calendar'] }),
      ]);
    },
  });
}

export function useUpdateShowtimeStatus(showtimeId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { status: ShowtimeStatusValue; cancellationReason?: string }) =>
      apiRequest<AdminShowtimeDetailDto>(`/admin/showtimes/${showtimeId}/status`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'showtimes'] }),
        queryClient.invalidateQueries({ queryKey: phase6QueryKeys.showtime(showtimeId) }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'showtime-calendar'] }),
      ]);
    },
  });
}

export interface CalendarParams {
  view: 'day' | 'week' | 'month';
  date: string;
  branchId?: string;
  cinemaId?: string;
  screenId?: string;
  movieId?: string;
  status?: ShowtimeStatusValue | '';
}

export function useShowtimeCalendar(params: CalendarParams) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: phase6QueryKeys.showtimeCalendar(params as unknown as Record<string, unknown>),
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<{
        view: 'day' | 'week' | 'month';
        rangeStart: string;
        rangeEnd: string;
        items: AdminShowtimeSummaryDto[];
      }>(
        `/admin/showtimes/calendar${buildQuery({
          view: params.view,
          date: params.date,
          branchId: params.branchId || undefined,
          cinemaId: params.cinemaId || undefined,
          screenId: params.screenId || undefined,
          movieId: params.movieId || undefined,
          status: params.status || undefined,
        })}`,
        { accessToken },
      ),
  });
}

// -------------------- PUBLIC CATALOGUE --------------------

export function usePublicGenres() {
  return useQuery({
    queryKey: phase6QueryKeys.publicGenres,
    queryFn: () => apiRequest<Array<{ id: string; name: string; slug: string }>>('/public/genres'),
  });
}

export function usePublicBranches() {
  return useQuery({
    queryKey: phase6QueryKeys.publicBranches,
    queryFn: () => apiRequest<PublicBranchSummaryDto[]>('/public/branches'),
  });
}

export interface ListPublicMoviesParams {
  page?: number;
  limit?: number;
  search?: string;
  genreId?: string;
  language?: string;
  branchId?: string;
  status?: 'PUBLISHED' | 'COMING_SOON' | 'NOW_SHOWING' | '';
}

export function usePublicMovies(
  params: ListPublicMoviesParams = {},
  endpoint:
    | '/public/movies'
    | '/public/movies/now-showing'
    | '/public/movies/coming-soon' = '/public/movies',
) {
  return useQuery({
    queryKey: [endpoint, params] as const,
    queryFn: () =>
      apiRequest<PaginatedResponse<PublicMovieSummaryDto>>(
        `${endpoint}${buildQuery({
          page: params.page ?? 1,
          limit: params.limit ?? 12,
          search: params.search || undefined,
          genreId: params.genreId || undefined,
          language: params.language || undefined,
          branchId: params.branchId || undefined,
          status: params.status || undefined,
        })}`,
      ),
  });
}

export function usePublicMovieDetail(slug: string) {
  return useQuery({
    queryKey: phase6QueryKeys.publicMovieSlug(slug),
    enabled: Boolean(slug),
    queryFn: () => apiRequest<PublicMovieDetailDto>(`/public/movies/${slug}`),
  });
}

export function usePublicShowtimes(params: {
  movieId?: string;
  branchId?: string;
  date?: string;
  language?: string;
}) {
  return useQuery({
    queryKey: phase6QueryKeys.publicShowtimes(params as Record<string, unknown>),
    queryFn: () =>
      apiRequest<PublicShowtimeDto[]>(
        `/public/showtimes${buildQuery({
          movieId: params.movieId || undefined,
          branchId: params.branchId || undefined,
          date: params.date || undefined,
          language: params.language || undefined,
        })}`,
      ),
  });
}
