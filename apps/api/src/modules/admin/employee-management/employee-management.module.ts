import { Module } from '@nestjs/common';

import { PasswordService } from '../../auth/password.service';
import { EmployeeManagementController } from './employee-management.controller';
import { EmployeeManagementService } from './employee-management.service';

@Module({
  controllers: [EmployeeManagementController],
  providers: [EmployeeManagementService, PasswordService],
  exports: [EmployeeManagementService],
})
export class EmployeeManagementModule {}
