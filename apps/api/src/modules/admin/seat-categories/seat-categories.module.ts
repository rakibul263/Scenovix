import { Module } from '@nestjs/common';

import { SeatCategoriesController } from './seat-categories.controller';
import { SeatCategoriesService } from './seat-categories.service';

@Module({
  controllers: [SeatCategoriesController],
  providers: [SeatCategoriesService],
  exports: [SeatCategoriesService],
})
export class SeatCategoriesModule {}
