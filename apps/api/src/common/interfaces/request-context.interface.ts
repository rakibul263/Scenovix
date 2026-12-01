import type { AssignedBranchSummary, AuthPortal, RoleCode } from '@scenovix/shared';
import type { Request } from 'express';

export interface JwtAccessPayload {
  sub: string;
  sessionId: string;
  tokenVersion: number;
  iat?: number;
  exp?: number;
  iss?: string;
  aud?: string;
}

export interface AuthenticatedUserContext {
  id: string;
  email: string | null;
  phone: string | null;
  status: string;
  tokenVersion: number;
  firstName: string;
  lastName: string;
  displayName: string | null;
  emailVerifiedAt: Date | null;
  roles: RoleCode[];
  permissions: string[];
  assignedBranches: AssignedBranchSummary[];
  sessionId: string;
  portal: AuthPortal;
}

export interface RequestWithAuth extends Request {
  user?: AuthenticatedUserContext;
  branchId?: string;
}
