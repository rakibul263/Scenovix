import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';

import { Public } from '../../../common/decorators/public.decorator';
import { SeatAvailabilityService } from '../seat-availability.service';

@Public()
@Controller('public/showtimes')
export class PublicShowtimeSeatsController {
  constructor(private readonly seatAvailabilityService: SeatAvailabilityService) {}

  @Get(':showtimeId/seats')
  async getShowtimeSeats(@Param('showtimeId', new ParseUUIDPipe()) showtimeId: string) {
    const data = await this.seatAvailabilityService.getPublicShowtimeSeatMap(showtimeId);
    return {
      success: true,
      data,
    };
  }
}
