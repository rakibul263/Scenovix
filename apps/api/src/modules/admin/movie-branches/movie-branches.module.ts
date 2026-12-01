import { Module } from '@nestjs/common';

import { MovieBranchesController } from './movie-branches.controller';
import { MovieBranchesService } from './movie-branches.service';

@Module({
  controllers: [MovieBranchesController],
  providers: [MovieBranchesService],
  exports: [MovieBranchesService],
})
export class MovieBranchesModule {}
