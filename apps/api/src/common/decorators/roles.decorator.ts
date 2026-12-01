import { SetMetadata } from '@nestjs/common';
import type { RoleCode } from '@scenovix/shared';

export const ROLES_KEY = 'scenovix:roles';

export const Roles = (...roles: RoleCode[]) => SetMetadata(ROLES_KEY, roles);
