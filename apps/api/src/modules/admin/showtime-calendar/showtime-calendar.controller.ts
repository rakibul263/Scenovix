import { Controller, Get, Query } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type { AuthenticatedUserContext } from '../../../common/interfaces/request-context.interface';
import { ShowtimeCalendarQueryDto } from '../showtimes/dto/showtimes.dto';
import { ShowtimeCalendarService } from './showtime-calendar.service';

@Roles(RoleCode.SuperAdmin, RoleCode.BranchManager)
@Controller('admin/showtimes/calendar')
export class ShowtimeCalendarController {
  constructor(private readonly showtimeCalendarService: ShowtimeCalendarService) {}

  @Permissions(PermissionCode.CinemaView)
  @Get()
  async getCalendar(
    @Query() query: ShowtimeCalendarQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.showtimeCalendarService.getCalendar(query, actor);
    return {
      success: true,
      data,
    };
  }
}
