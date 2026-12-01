import { Module } from '@nestjs/common';

import { LayoutValidationService } from './layout-validation.service';

@Module({
  providers: [LayoutValidationService],
  exports: [LayoutValidationService],
})
export class LayoutValidationModule {}
