import { Module } from '@nestjs/common';

import { MovieMediaModule } from '../movie-media/movie-media.module';
import { CastCrewService } from './cast-crew.service';

@Module({
  imports: [MovieMediaModule],
  providers: [CastCrewService],
  exports: [CastCrewService],
})
export class CastCrewModule {}
