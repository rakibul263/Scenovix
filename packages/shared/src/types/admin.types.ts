import type { RoleCode } from '../enums/auth.enum';

export type BranchStatusValue = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE' | 'ARCHIVED';
export type UserStatusValue = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'PENDING_VERIFICATION';
export type EmployeeStatusValue = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export interface PaginatedResponse<TItem> {
  items: TItem[];
  meta: PaginationMeta;
}

export interface AdminAuditLogDto {
  id: string;
  actorUserId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  branchId: string | null;
  branchName: string | null;
  branchCode: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface AdminBranchSummaryDto {
  id: string;
  name: string;
  code: string;
  slug: string;
  address: string;
  city: string;
  country: string;
  phone: string | null;
  email: string | null;
  timezone: string;
  currency: string;
  status: BranchStatusValue;
  manager: {
    id: string;
    name: string;
    email: string | null;
  } | null;
  employeeCount: number;
  screenCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminBranchEmployeeItemDto {
  userId: string;
  employeeCode: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  employeeStatus: EmployeeStatusValue;
  accountStatus: UserStatusValue;
  roles: RoleCode[];
  assignedAt: string;
}

export interface AdminBranchDetailDto extends AdminBranchSummaryDto {
  description: string | null;
  logoUrl: string | null;
  area: string | null;
  stateDivision: string | null;
  postalCode: string | null;
  alternativePhone: string | null;
  website: string | null;
  latitude: string | null;
  longitude: string | null;
  openingTime: string;
  closingTime: string;
  operatingDays: string[];
  archivedAt: string | null;
  cinemaCount: number;
  showtimeCount: number;
  bookingCount: number;
  employees: AdminBranchEmployeeItemDto[];
}

export interface AdminEmployeeBranchAssignmentDto {
  branchId: string;
  branchCode: string;
  branchName: string;
  branchStatus: BranchStatusValue;
  employeeCode: string;
  jobTitle: string | null;
  employeeStatus: EmployeeStatusValue;
  assignedAt: string;
}

export interface AdminEmployeeSummaryDto {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: UserStatusValue;
  roles: RoleCode[];
  branches: AdminEmployeeBranchAssignmentDto[];
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminEmployeeDetailDto extends AdminEmployeeSummaryDto {
  displayName: string | null;
  emailVerifiedAt: string | null;
  deactivatedAt: string | null;
  updatedAt: string;
  recentActivities: AdminAuditLogDto[];
  pendingInvitation: {
    expiresAt: string;
    createdAt: string;
  } | null;
}

export interface AdminDashboardStatsDto {
  totalBranches: number;
  activeBranches: number;
  inactiveBranches: number;
  archivedBranches: number;
  totalEmployees: number;
  activeEmployees: number;
  totalScreens: number;
  totalMovies: number;
  totalShowtimes: number;
  totalBookings: number;
  totalTicketsSold: number;
  totalRevenue: string;
  currency: string;
}

export interface BranchStatusDistributionItem {
  status: BranchStatusValue;
  count: number;
}

export interface AdminDashboardOverviewDto {
  stats: AdminDashboardStatsDto;
  branchStatusDistribution: BranchStatusDistributionItem[];
  recentBranches: AdminBranchSummaryDto[];
  recentEmployees: AdminEmployeeSummaryDto[];
  recentActivities: AdminAuditLogDto[];
  systemHealth: {
    apiStatus: 'healthy';
    databaseConnected: boolean;
    checkedAt: string;
  };
}

export interface BranchPerformanceItemDto {
  branchId: string;
  branchName: string;
  branchCode: string;
  city: string;
  status: BranchStatusValue;
  employeeCount: number;
  screenCount: number;
  showtimeCount: number;
  bookingCount: number;
  revenue: string;
  currency: string;
}

export interface AdminPermissionDto {
  id: string;
  code: string;
  resource: string;
  action: string;
  description: string | null;
}

export interface AdminRoleSummaryDto {
  id: string;
  code: RoleCode;
  name: string;
  description: string | null;
  isSystem: boolean;
  isBranchScoped: boolean;
  assignedCount: number;
  permissionCount: number;
}

export interface AdminRoleDetailDto extends AdminRoleSummaryDto {
  permissions: AdminPermissionDto[];
}

export interface AdminSystemSettingsDto {
  general: {
    platformName: string;
    platformLogoUrl: string;
    defaultTimezone: string;
    defaultCurrency: string;
    defaultLanguage: string;
  };
  regional: {
    country: string;
    dateFormat: string;
    timeFormat: '12h' | '24h';
    currencyDisplayFormat: string;
  };
  platform: {
    maintenanceMode: boolean;
    customerRegistrationEnabled: boolean;
    defaultHoldDurationSeconds: number;
    maxSeatsPerBooking: number;
  };
  notifications: {
    emailEnabled: boolean;
    providerConfigured: boolean;
    providerStatus: 'CONFIGURED' | 'NOT_CONFIGURED';
    bookingConfirmationEnabled: boolean;
    employeeInviteEnabled: boolean;
  };
  updatedAt: string | null;
}
