import { Module } from '@nestjs/common';

import { MovieMediaController } from './movie-media.controller';
import { MovieMediaService } from './movie-media.service';

@Module({
  controllers: [MovieMediaController],
  providers: [MovieMediaService],
  exports: [MovieMediaService],
})
export class MovieMediaModule {}
