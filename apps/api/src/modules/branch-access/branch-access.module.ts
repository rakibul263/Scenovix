import { Global, Module } from '@nestjs/common';

import { BranchAccessController } from './branch-access.controller';
import { BranchAccessService } from './branch-access.service';

@Global()
@Module({
  controllers: [BranchAccessController],
  providers: [BranchAccessService],
  exports: [BranchAccessService],
})
export class BranchAccessModule {}
