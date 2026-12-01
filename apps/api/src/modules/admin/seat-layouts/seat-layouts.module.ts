import { Module } from '@nestjs/common';

import { LayoutValidationModule } from '../layout-validation/layout-validation.module';
import { SeatLayoutsController } from './seat-layouts.controller';
import { SeatLayoutsService } from './seat-layouts.service';

@Module({
  imports: [LayoutValidationModule],
  controllers: [SeatLayoutsController],
  providers: [SeatLayoutsService],
  exports: [SeatLayoutsService],
})
export class SeatLayoutsModule {}
