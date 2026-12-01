import { Module } from '@nestjs/common';

import { PermissionManagementController } from './permission-management.controller';
import { RoleManagementController } from './role-management.controller';
import { RoleManagementService } from './role-management.service';

@Module({
  controllers: [RoleManagementController, PermissionManagementController],
  providers: [RoleManagementService],
  exports: [RoleManagementService],
})
export class RoleManagementModule {}
