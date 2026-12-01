'use client';

import type { CustomerChangePasswordInput, CustomerProfileUpdateInput } from '@scenovix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getPublicBranchBySlug, listPublicBranches } from '@/lib/api/customer-branches.api';
import {
  type CustomerMoviesQuery,
  getPublicMovieBySlug,
  listPublicGenres,
  listPublicMovies,
} from '@/lib/api/customer-movies.api';
import {
  changeCustomerPassword,
  getCustomerProfile,
  listCustomerSessions,
  revokeCustomerSession,
  updateCustomerProfile,
} from '@/lib/api/customer-profile.api';
import { getPublicShowtimeDetail, listPublicShowtimes } from '@/lib/api/customer-showtimes.api';
import { isValidUuid } from '@/lib/navigation-security';
import { useAuth } from '@/providers/auth-provider';

export const customerQueryKeys = {
  genres: ['customer', 'public', 'genres'] as const,
  branches: ['customer', 'public', 'branches'] as const,
  branchDetail: (slug: string) => ['customer', 'public', 'branch', slug] as const,
  movies: (endpoint: string, params: CustomerMoviesQuery) =>
    ['customer', 'public', 'movies', endpoint, params] as const,
  movieDetail: (slug: string) => ['customer', 'public', 'movie', slug] as const,
  showtimes: (params: Record<string, unknown>) =>
    ['customer', 'public', 'showtimes', params] as const,
  showtimeDetail: (showtimeId: string) =>
    ['customer', 'public', 'showtime-detail', showtimeId] as const,
  profile: (userId?: string) => ['customer', 'account', 'profile', userId ?? 'me'] as const,
  sessions: (userId?: string) => ['customer', 'account', 'sessions', userId ?? 'me'] as const,
};

export function useCustomerGenres() {
  return useQuery({
    queryKey: customerQueryKeys.genres,
    queryFn: ({ signal }) => listPublicGenres(signal),
    staleTime: 60_000,
  });
}

export function useCustomerBranches() {
  return useQuery({
    queryKey: customerQueryKeys.branches,
    queryFn: ({ signal }) => listPublicBranches(signal),
    staleTime: 60_000,
  });
}

export function useCustomerBranchDetail(slug: string) {
  return useQuery({
    queryKey: customerQueryKeys.branchDetail(slug),
    enabled: Boolean(slug),
    queryFn: ({ signal }) => getPublicBranchBySlug(slug, signal),
    retry: (failureCount, err) => {
      const status = (err as { statusCode?: number })?.statusCode;
      if (status === 404) return false;
      return failureCount < 1;
    },
  });
}

export function useCustomerMovies(
  params: CustomerMoviesQuery = {},
  endpoint:
    | '/public/movies'
    | '/public/movies/now-showing'
    | '/public/movies/coming-soon' = '/public/movies',
) {
  return useQuery({
    queryKey: customerQueryKeys.movies(endpoint, params),
    queryFn: ({ signal }) => listPublicMovies(params, endpoint, signal),
    placeholderData: (prev) => prev,
  });
}

export function useCustomerMovieDetail(slug: string) {
  return useQuery({
    queryKey: customerQueryKeys.movieDetail(slug),
    enabled: Boolean(slug),
    queryFn: ({ signal }) => getPublicMovieBySlug(slug, signal),
    retry: (failureCount, err) => {
      const status = (err as { statusCode?: number })?.statusCode;
      if (status === 404) return false;
      return failureCount < 1;
    },
  });
}

export function useCustomerShowtimes(params: {
  movieId?: string;
  branchId?: string;
  date?: string;
  language?: string;
}) {
  return useQuery({
    queryKey: customerQueryKeys.showtimes(params as Record<string, unknown>),
    queryFn: ({ signal }) => listPublicShowtimes(params, signal),
  });
}

export function useCustomerShowtimeDetail(showtimeId: string) {
  return useQuery({
    queryKey: customerQueryKeys.showtimeDetail(showtimeId),
    enabled: isValidUuid(showtimeId),
    queryFn: ({ signal }) => getPublicShowtimeDetail(showtimeId, signal),
    retry: (failureCount, err) => {
      const status = (err as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 400) return false;
      return failureCount < 1;
    },
  });
}

export function useCustomerProfile() {
  const { accessToken, user } = useAuth();
  return useQuery({
    queryKey: customerQueryKeys.profile(user?.id),
    enabled: Boolean(accessToken && user),
    queryFn: ({ signal }) => getCustomerProfile(accessToken, signal),
  });
}

export function useUpdateCustomerProfile() {
  const { accessToken, user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CustomerProfileUpdateInput) =>
      updateCustomerProfile(accessToken, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(customerQueryKeys.profile(user?.id), updated);
    },
  });
}

export function useChangeCustomerPassword() {
  const { accessToken, user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CustomerChangePasswordInput) =>
      changeCustomerPassword(accessToken, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.sessions(user?.id) });
    },
  });
}

export function useCustomerSessions() {
  const { accessToken, user } = useAuth();
  return useQuery({
    queryKey: customerQueryKeys.sessions(user?.id),
    enabled: Boolean(accessToken && user),
    queryFn: ({ signal }) => listCustomerSessions(accessToken, signal),
  });
}

export function useRevokeCustomerSession() {
  const { accessToken, user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => revokeCustomerSession(accessToken, sessionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.sessions(user?.id) });
    },
  });
}
