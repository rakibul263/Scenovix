import { Module } from '@nestjs/common';

import { ShowtimesModule } from '../showtimes/showtimes.module';
import { ShowtimeCalendarController } from './showtime-calendar.controller';
import { ShowtimeCalendarService } from './showtime-calendar.service';

@Module({
  imports: [ShowtimesModule],
  controllers: [ShowtimeCalendarController],
  providers: [ShowtimeCalendarService],
  exports: [ShowtimeCalendarService],
})
export class ShowtimeCalendarModule {}
