import { SetMetadata } from '@nestjs/common';
import type { PermissionCode } from '@scenovix/shared';

export const PERMISSIONS_KEY = 'scenovix:permissions';

export const Permissions = (...permissions: Array<PermissionCode | string>) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
