'use client';

import type {
  AdminCinemaDetailDto,
  AdminCinemaSummaryDto,
  AdminScreenDetailDto,
  AdminScreenSummaryDto,
  CinemaStatusValue,
  CreateCinemaInput,
  CreateScreenInput,
  CreateSeatCategoryInput,
  LayoutValidationResultDto,
  PaginatedResponse,
  PublishLayoutInput,
  SaveLayoutDraftInput,
  ScreenLayoutDataDto,
  ScreenLayoutVersionSummaryDto,
  ScreenLayoutWorkspaceDto,
  ScreenStatusValue,
  ScreenTypeValue,
  SeatCategoryDto,
  UpdateCinemaInput,
  UpdateScreenInput,
  UpdateSeatCategoryInput,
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

export const cinemaQueryKeys = {
  cinemas: (params: Record<string, unknown>) => ['admin', 'cinemas', params] as const,
  cinema: (cinemaId: string) => ['admin', 'cinemas', cinemaId] as const,
  screens: (params: Record<string, unknown>) => ['admin', 'screens', params] as const,
  screen: (screenId: string) => ['admin', 'screens', screenId] as const,
  seatCategories: ['admin', 'seat-categories'] as const,
  screenLayout: (screenId: string) => ['admin', 'screen-layout', screenId] as const,
  screenLayoutVersions: (screenId: string) =>
    ['admin', 'screen-layout-versions', screenId] as const,
  screenLayoutVersion: (screenId: string, versionId: string) =>
    ['admin', 'screen-layout-version', screenId, versionId] as const,
};

export interface ListCinemasParams {
  page?: number;
  limit?: number;
  search?: string;
  branchId?: string;
  status?: CinemaStatusValue | '';
  sortBy?: 'name' | 'code' | 'status' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export function useAdminCinemas(params: ListCinemasParams = {}) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: cinemaQueryKeys.cinemas(params as Record<string, unknown>),
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<PaginatedResponse<AdminCinemaSummaryDto>>(
        `/admin/cinemas${buildQuery({
          page: params.page ?? 1,
          limit: params.limit ?? 10,
          search: params.search,
          branchId: params.branchId,
          status: params.status || undefined,
          sortBy: params.sortBy,
          sortOrder: params.sortOrder,
        })}`,
        { accessToken },
      ),
  });
}

export function useAdminCinema(cinemaId: string) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: cinemaQueryKeys.cinema(cinemaId),
    enabled: Boolean(accessToken && cinemaId),
    queryFn: () => apiRequest<AdminCinemaDetailDto>(`/admin/cinemas/${cinemaId}`, { accessToken }),
  });
}

export function useCreateCinema() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateCinemaInput) =>
      apiRequest<AdminCinemaDetailDto>('/admin/cinemas', {
        method: 'POST',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'cinemas'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'branches'] }),
      ]);
    },
  });
}

export function useUpdateCinema(cinemaId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateCinemaInput) =>
      apiRequest<AdminCinemaDetailDto>(`/admin/cinemas/${cinemaId}`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'cinemas'] }),
        queryClient.invalidateQueries({ queryKey: cinemaQueryKeys.cinema(cinemaId) }),
      ]);
    },
  });
}

export function useUpdateCinemaStatus(cinemaId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { status: CinemaStatusValue; reason?: string }) =>
      apiRequest<AdminCinemaDetailDto>(`/admin/cinemas/${cinemaId}/status`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'cinemas'] }),
        queryClient.invalidateQueries({ queryKey: cinemaQueryKeys.cinema(cinemaId) }),
      ]);
    },
  });
}

export interface ListScreensParams {
  page?: number;
  limit?: number;
  search?: string;
  branchId?: string;
  cinemaId?: string;
  screenType?: ScreenTypeValue | '';
  status?: ScreenStatusValue | '';
  sortBy?: 'name' | 'screenNumber' | 'screenType' | 'status' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export function useAdminScreens(params: ListScreensParams = {}) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: cinemaQueryKeys.screens(params as Record<string, unknown>),
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<PaginatedResponse<AdminScreenSummaryDto>>(
        `/admin/screens${buildQuery({
          page: params.page ?? 1,
          limit: params.limit ?? 10,
          search: params.search,
          branchId: params.branchId,
          cinemaId: params.cinemaId,
          screenType: params.screenType || undefined,
          status: params.status || undefined,
          sortBy: params.sortBy,
          sortOrder: params.sortOrder,
        })}`,
        { accessToken },
      ),
  });
}

export function useAdminScreen(screenId: string) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: cinemaQueryKeys.screen(screenId),
    enabled: Boolean(accessToken && screenId),
    queryFn: () => apiRequest<AdminScreenDetailDto>(`/admin/screens/${screenId}`, { accessToken }),
  });
}

export function useCreateScreen() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateScreenInput) =>
      apiRequest<AdminScreenDetailDto>('/admin/screens', {
        method: 'POST',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'screens'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'cinemas'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'branches'] }),
      ]);
    },
  });
}

export function useUpdateScreen(screenId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateScreenInput) =>
      apiRequest<AdminScreenDetailDto>(`/admin/screens/${screenId}`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'screens'] }),
        queryClient.invalidateQueries({ queryKey: cinemaQueryKeys.screen(screenId) }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'cinemas'] }),
      ]);
    },
  });
}

export function useUpdateScreenStatus(screenId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { status: ScreenStatusValue; reason?: string }) =>
      apiRequest<AdminScreenDetailDto>(`/admin/screens/${screenId}/status`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'screens'] }),
        queryClient.invalidateQueries({ queryKey: cinemaQueryKeys.screen(screenId) }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'cinemas'] }),
      ]);
    },
  });
}

export function useSeatCategories(includeInactive = true) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: [...cinemaQueryKeys.seatCategories, includeInactive],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<SeatCategoryDto[]>(
        `/admin/seat-categories?includeInactive=${includeInactive ? 'true' : 'false'}`,
        { accessToken },
      ),
  });
}

export function useCreateSeatCategory() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateSeatCategoryInput) =>
      apiRequest<SeatCategoryDto>('/admin/seat-categories', {
        method: 'POST',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: cinemaQueryKeys.seatCategories }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'screen-layout'] }),
      ]);
    },
  });
}

export function useUpdateSeatCategory() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      categoryId,
      payload,
    }: {
      categoryId: string;
      payload: UpdateSeatCategoryInput;
    }) =>
      apiRequest<SeatCategoryDto>(`/admin/seat-categories/${categoryId}`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: cinemaQueryKeys.seatCategories }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'screen-layout'] }),
      ]);
    },
  });
}

export function useUpdateSeatCategoryStatus() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ categoryId, isActive }: { categoryId: string; isActive: boolean }) =>
      apiRequest<SeatCategoryDto>(`/admin/seat-categories/${categoryId}/status`, {
        method: 'PATCH',
        accessToken,
        body: { isActive },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: cinemaQueryKeys.seatCategories });
    },
  });
}

export function useScreenLayoutWorkspace(screenId: string) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: cinemaQueryKeys.screenLayout(screenId),
    enabled: Boolean(accessToken && screenId),
    queryFn: () =>
      apiRequest<ScreenLayoutWorkspaceDto>(`/admin/screens/${screenId}/layout`, {
        accessToken,
      }),
  });
}

export function useScreenLayoutVersion(screenId: string, versionId?: string) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: cinemaQueryKeys.screenLayoutVersion(screenId, versionId ?? 'none'),
    enabled: Boolean(accessToken && screenId && versionId),
    queryFn: () =>
      apiRequest<ScreenLayoutDataDto>(`/admin/screens/${screenId}/layout/versions/${versionId}`, {
        accessToken,
      }),
  });
}

export function useScreenLayoutVersions(screenId: string) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: cinemaQueryKeys.screenLayoutVersions(screenId),
    enabled: Boolean(accessToken && screenId),
    queryFn: () =>
      apiRequest<ScreenLayoutVersionSummaryDto[]>(`/admin/screens/${screenId}/layout/versions`, {
        accessToken,
      }),
  });
}

export function useValidateScreenLayout(screenId: string) {
  const { accessToken } = useAuth();
  return useMutation({
    mutationFn: (versionId?: string) =>
      apiRequest<LayoutValidationResultDto>(
        `/admin/screens/${screenId}/layout/validate${versionId ? `?versionId=${versionId}` : ''}`,
        { accessToken },
      ),
  });
}

export function useSaveScreenLayoutDraft(screenId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SaveLayoutDraftInput) =>
      apiRequest<ScreenLayoutWorkspaceDto>(`/admin/screens/${screenId}/layout/draft`, {
        method: 'PUT',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: cinemaQueryKeys.screenLayout(screenId) }),
        queryClient.invalidateQueries({ queryKey: cinemaQueryKeys.screen(screenId) }),
        queryClient.invalidateQueries({ queryKey: cinemaQueryKeys.screenLayoutVersions(screenId) }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'screens'] }),
      ]);
    },
  });
}

export function usePublishScreenLayout(screenId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: PublishLayoutInput) =>
      apiRequest<ScreenLayoutWorkspaceDto>(`/admin/screens/${screenId}/layout/publish`, {
        method: 'POST',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: cinemaQueryKeys.screenLayout(screenId) }),
        queryClient.invalidateQueries({ queryKey: cinemaQueryKeys.screen(screenId) }),
        queryClient.invalidateQueries({ queryKey: cinemaQueryKeys.screenLayoutVersions(screenId) }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'screens'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'cinemas'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}
