'use client';

import type {
  AdminAuditLogDto,
  AdminBranchDetailDto,
  AdminBranchSummaryDto,
  AdminDashboardOverviewDto,
  AdminEmployeeDetailDto,
  AdminEmployeeSummaryDto,
  AdminPermissionDto,
  AdminRoleDetailDto,
  AdminRoleSummaryDto,
  AdminSystemSettingsDto,
  AuthenticatedUserDto,
  BranchPerformanceItemDto,
  BranchStatusValue,
  CreateBranchInput,
  CreateEmployeeInput,
  PaginatedResponse,
  RoleCode,
  UpdateBranchInput,
  UpdateEmployeeInput,
  UpdateSystemSettingsInput,
  UserStatusValue,
} from '@scenovix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiRequest } from '@/lib/api-client';
import { useAuth } from '@/providers/auth-provider';

function buildQueryString(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      sp.set(key, String(value));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export const adminQueryKeys = {
  overview: ['admin', 'overview'] as const,
  branchPerformance: ['admin', 'branch-performance'] as const,
  branches: (params: Record<string, unknown>) => ['admin', 'branches', params] as const,
  branch: (branchId: string) => ['admin', 'branches', branchId] as const,
  employees: (params: Record<string, unknown>) => ['admin', 'employees', params] as const,
  employee: (employeeId: string) => ['admin', 'employees', employeeId] as const,
  roles: ['admin', 'roles'] as const,
  role: (roleId: string) => ['admin', 'roles', roleId] as const,
  permissions: (params: Record<string, unknown>) => ['admin', 'permissions', params] as const,
  auditLogs: (params: Record<string, unknown>) => ['admin', 'audit-logs', params] as const,
  settings: ['admin', 'settings'] as const,
};

export function useAdminDashboardOverview() {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: adminQueryKeys.overview,
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<AdminDashboardOverviewDto>('/admin/dashboard/overview', {
        accessToken,
      }),
  });
}

export function useAdminBranchPerformance() {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: adminQueryKeys.branchPerformance,
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<BranchPerformanceItemDto[]>('/admin/dashboard/branch-performance', {
        accessToken,
      }),
  });
}

export interface ListBranchesParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: BranchStatusValue | '';
  city?: string;
  sortBy?: 'name' | 'code' | 'city' | 'status' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export function useAdminBranches(params: ListBranchesParams = {}) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: adminQueryKeys.branches(params as Record<string, unknown>),
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<PaginatedResponse<AdminBranchSummaryDto>>(
        `/admin/branches${buildQueryString({
          page: params.page ?? 1,
          limit: params.limit ?? 10,
          search: params.search,
          status: params.status || undefined,
          city: params.city,
          sortBy: params.sortBy,
          sortOrder: params.sortOrder,
        })}`,
        { accessToken },
      ),
  });
}

export function useAdminBranch(branchId: string) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: adminQueryKeys.branch(branchId),
    enabled: Boolean(accessToken && branchId),
    queryFn: () =>
      apiRequest<AdminBranchDetailDto>(`/admin/branches/${branchId}`, {
        accessToken,
      }),
  });
}

export function useCreateBranch() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateBranchInput) =>
      apiRequest<AdminBranchDetailDto>('/admin/branches', {
        method: 'POST',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'branches'] }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.overview }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.branchPerformance }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateBranch(branchId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateBranchInput) =>
      apiRequest<AdminBranchDetailDto>(`/admin/branches/${branchId}`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'branches'] }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.branch(branchId) }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.overview }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateBranchStatus(branchId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { status: BranchStatusValue; reason?: string }) =>
      apiRequest<AdminBranchDetailDto>(`/admin/branches/${branchId}/status`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'branches'] }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.branch(branchId) }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.overview }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.branchPerformance }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export interface ListEmployeesParams {
  page?: number;
  limit?: number;
  search?: string;
  branchId?: string;
  roleCode?: RoleCode | '';
  status?: UserStatusValue | '';
  sortBy?: 'fullName' | 'email' | 'status' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export function useAdminEmployees(params: ListEmployeesParams = {}) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: adminQueryKeys.employees(params as Record<string, unknown>),
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<PaginatedResponse<AdminEmployeeSummaryDto>>(
        `/admin/employees${buildQueryString({
          page: params.page ?? 1,
          limit: params.limit ?? 10,
          search: params.search,
          branchId: params.branchId,
          roleCode: params.roleCode || undefined,
          status: params.status || undefined,
          sortBy: params.sortBy,
          sortOrder: params.sortOrder,
        })}`,
        { accessToken },
      ),
  });
}

export function useAdminEmployee(employeeId: string) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: adminQueryKeys.employee(employeeId),
    enabled: Boolean(accessToken && employeeId),
    queryFn: () =>
      apiRequest<AdminEmployeeDetailDto>(`/admin/employees/${employeeId}`, {
        accessToken,
      }),
  });
}

export function useCreateEmployee() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateEmployeeInput) =>
      apiRequest<AdminEmployeeDetailDto>('/admin/employees', {
        method: 'POST',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'employees'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'branches'] }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.overview }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateEmployee(employeeId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateEmployeeInput) =>
      apiRequest<AdminEmployeeDetailDto>(`/admin/employees/${employeeId}`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'employees'] }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.employee(employeeId) }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateEmployeeStatus(employeeId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED'; reason?: string }) =>
      apiRequest<AdminEmployeeDetailDto>(`/admin/employees/${employeeId}/status`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'employees'] }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.employee(employeeId) }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.overview }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateEmployeeBranchAssignments(employeeId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      assignments: Array<{
        branchId: string;
        employeeCode: string;
        jobTitle?: string;
        employeeStatus?: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
      }>;
    }) =>
      apiRequest<AdminEmployeeDetailDto>(`/admin/employees/${employeeId}/branch-assignments`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'employees'] }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.employee(employeeId) }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'branches'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateEmployeeRoles(employeeId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { branchId: string; roleCodes: RoleCode[] }) =>
      apiRequest<AdminEmployeeDetailDto>(`/admin/employees/${employeeId}/roles`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'employees'] }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.employee(employeeId) }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.roles }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export function useResetEmployeePassword(employeeId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { newPassword: string; reason?: string; revokeSessions?: boolean }) =>
      apiRequest<{ employeeId: string; passwordUpdatedAt: string; sessionsRevoked: boolean }>(
        `/admin/employees/${employeeId}/password`,
        {
          method: 'PATCH',
          accessToken,
          body: payload,
        },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.employee(employeeId) }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export function useAdminRoles() {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: adminQueryKeys.roles,
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<AdminRoleSummaryDto[]>('/admin/roles', {
        accessToken,
      }),
  });
}

export function useAdminRole(roleId: string) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: adminQueryKeys.role(roleId),
    enabled: Boolean(accessToken && roleId),
    queryFn: () =>
      apiRequest<AdminRoleDetailDto>(`/admin/roles/${roleId}`, {
        accessToken,
      }),
  });
}

export function useAdminPermissions(params: { resource?: string; search?: string } = {}) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: adminQueryKeys.permissions(params),
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<AdminPermissionDto[]>(
        `/admin/permissions${buildQueryString({
          resource: params.resource,
          search: params.search,
        })}`,
        { accessToken },
      ),
  });
}

export function useUpdateRolePermissions(roleId: string) {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { permissionIds: string[] }) =>
      apiRequest<AdminRoleDetailDto>(`/admin/roles/${roleId}/permissions`, {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.roles }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.role(roleId) }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export interface ListAuditLogsParams {
  page?: number;
  limit?: number;
  from?: string;
  to?: string;
  actorUserId?: string;
  branchId?: string;
  action?: string;
  resourceType?: string;
  search?: string;
  sortOrder?: 'asc' | 'desc';
}

export function useAdminAuditLogs(params: ListAuditLogsParams = {}) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: adminQueryKeys.auditLogs(params as Record<string, unknown>),
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<PaginatedResponse<AdminAuditLogDto>>(
        `/admin/audit-logs${buildQueryString({
          page: params.page ?? 1,
          limit: params.limit ?? 20,
          from: params.from,
          to: params.to,
          actorUserId: params.actorUserId,
          branchId: params.branchId,
          action: params.action,
          resourceType: params.resourceType,
          search: params.search,
          sortOrder: params.sortOrder,
        })}`,
        { accessToken },
      ),
  });
}

export function useAdminSettings() {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: adminQueryKeys.settings,
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<AdminSystemSettingsDto>('/admin/settings', {
        accessToken,
      }),
  });
}

export function useUpdateAdminSettings() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateSystemSettingsInput) =>
      apiRequest<AdminSystemSettingsDto>('/admin/settings', {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.settings }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateAdminProfile() {
  const { accessToken, refreshSession } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      firstName?: string;
      lastName?: string;
      displayName?: string;
      phone?: string;
      preferredLanguage?: string;
    }) =>
      apiRequest<AuthenticatedUserDto>('/admin/profile', {
        method: 'PATCH',
        accessToken,
        body: payload,
      }),
    onSuccess: async () => {
      await refreshSession();
      await queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
    },
  });
}
