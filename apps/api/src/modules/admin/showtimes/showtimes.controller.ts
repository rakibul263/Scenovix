import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../../common/interfaces/request-context.interface';
import {
  CreateShowtimeDto,
  ListShowtimesQueryDto,
  ShowtimeAvailabilityQueryDto,
  UpdateShowtimeDto,
  UpdateShowtimeStatusDto,
} from './dto/showtimes.dto';
import { ShowtimesService } from './showtimes.service';

@Roles(RoleCode.SuperAdmin, RoleCode.BranchManager)
@Controller('admin/showtimes')
export class ShowtimesController {
  constructor(private readonly showtimesService: ShowtimesService) {}

  @Permissions(PermissionCode.CinemaView)
  @Get()
  async listShowtimes(
    @Query() query: ListShowtimesQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.showtimesService.listShowtimes(query, actor);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.CinemaView)
  @Get('availability')
  async checkAvailability(
    @Query() query: ShowtimeAvailabilityQueryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.showtimesService.checkAvailability(query, actor);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.ShowtimeCreate)
  @Post()
  async createShowtime(
    @Body() dto: CreateShowtimeDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.showtimesService.createShowtime(dto, actor, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.CinemaView)
  @Get(':showtimeId')
  async getShowtime(
    @Param('showtimeId', new ParseUUIDPipe()) showtimeId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.showtimesService.getShowtimeById(showtimeId, actor);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.ShowtimeUpdate)
  @Patch(':showtimeId')
  async updateShowtime(
    @Param('showtimeId', new ParseUUIDPipe()) showtimeId: string,
    @Body() dto: UpdateShowtimeDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.showtimesService.updateShowtime(showtimeId, dto, actor, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.ShowtimeManage)
  @Patch(':showtimeId/status')
  async updateShowtimeStatus(
    @Param('showtimeId', new ParseUUIDPipe()) showtimeId: string,
    @Body() dto: UpdateShowtimeStatusDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.showtimesService.updateShowtimeStatus(showtimeId, dto, actor, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }
}
