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
import { CinemasService } from './cinemas.service';
import {
  CreateCinemaDto,
  ListCinemasQueryDto,
  UpdateCinemaDto,
  UpdateCinemaStatusDto,
} from './dto/cinemas.dto';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/cinemas')
export class CinemasController {
  constructor(private readonly cinemasService: CinemasService) {}

  @Permissions(PermissionCode.CinemaView)
  @Get()
  async listCinemas(@Query() query: ListCinemasQueryDto) {
    const data = await this.cinemasService.listCinemas(query);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.CinemaCreate)
  @Post()
  async createCinema(
    @Body() dto: CreateCinemaDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.cinemasService.createCinema(dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.CinemaView)
  @Get(':cinemaId')
  async getCinema(@Param('cinemaId', new ParseUUIDPipe()) cinemaId: string) {
    const data = await this.cinemasService.getCinemaById(cinemaId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.CinemaUpdate)
  @Patch(':cinemaId')
  async updateCinema(
    @Param('cinemaId', new ParseUUIDPipe()) cinemaId: string,
    @Body() dto: UpdateCinemaDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.cinemasService.updateCinema(cinemaId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.CinemaUpdate)
  @Patch(':cinemaId/status')
  async updateCinemaStatus(
    @Param('cinemaId', new ParseUUIDPipe()) cinemaId: string,
    @Body() dto: UpdateCinemaStatusDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.cinemasService.updateCinemaStatus(cinemaId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }
}
