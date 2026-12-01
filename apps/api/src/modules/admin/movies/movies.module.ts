import { Module } from '@nestjs/common';

import { CastCrewModule } from '../cast-crew/cast-crew.module';
import { MovieBranchesModule } from '../movie-branches/movie-branches.module';
import { MovieMediaModule } from '../movie-media/movie-media.module';
import { MoviesController } from './movies.controller';
import { MoviesService } from './movies.service';

@Module({
  imports: [MovieMediaModule, CastCrewModule, MovieBranchesModule],
  controllers: [MoviesController],
  providers: [MoviesService],
  exports: [MoviesService],
})
export class MoviesModule {}
