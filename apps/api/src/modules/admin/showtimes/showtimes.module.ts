import { Module } from '@nestjs/common';

import { BranchAccessModule } from '../../branch-access/branch-access.module';
import { InventoryModule } from '../../inventory/inventory.module';
import { ShowtimesController } from './showtimes.controller';
import { ShowtimesService } from './showtimes.service';

@Module({
  imports: [BranchAccessModule, InventoryModule],
  controllers: [ShowtimesController],
  providers: [ShowtimesService],
  exports: [ShowtimesService],
})
export class ShowtimesModule {}
