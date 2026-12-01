import { Module } from '@nestjs/common';

import { BranchManagementController } from './branch-management.controller';
import { BranchManagementService } from './branch-management.service';

@Module({
  controllers: [BranchManagementController],
  providers: [BranchManagementService],
  exports: [BranchManagementService],
})
export class BranchManagementModule {}
