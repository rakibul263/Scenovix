import type { AuthPortal, RoleCode } from '../enums/auth.enum';

export interface AssignedBranchSummary {
  branchId: string;
  branchCode: string;
  branchName: string;
  employeeCode: string;
  employeeStatus: string;
}

export interface AuthenticatedUserDto {
  id: string;
  email: string | null;
  phone: string | null;
  status: string;
  firstName: string;
  lastName: string;
  displayName: string | null;
  emailVerifiedAt: string | null;
  roles: RoleCode[];
  permissions: string[];
  assignedBranches: AssignedBranchSummary[];
  sessionId: string;
  portal: AuthPortal;
}

export interface AuthTokenResponse {
  accessToken: string;
  expiresInSeconds: number;
  csrfToken: string;
  user: AuthenticatedUserDto;
}

export interface AuthSessionDto {
  id: string;
  portal: AuthPortal;
  deviceInfo: string | null;
  ipAddress: string | null;
  lastActiveAt: string;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface CustomerProfileDto {
  id: string;
  email: string | null;
  phone: string | null;
  status: string;
  firstName: string;
  lastName: string;
  displayName: string | null;
  preferredLanguage: string;
  emailVerifiedAt: string | null;
  createdAt: string;
}
