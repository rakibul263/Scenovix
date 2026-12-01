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
  CreateScreenDto,
  ListScreensQueryDto,
  UpdateScreenDto,
  UpdateScreenStatusDto,
} from './dto/screens.dto';
import { ScreensService } from './screens.service';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/screens')
export class ScreensController {
  constructor(private readonly screensService: ScreensService) {}

  @Permissions(PermissionCode.CinemaView)
  @Get()
  async listScreens(@Query() query: ListScreensQueryDto) {
    const data = await this.screensService.listScreens(query);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.ScreenManage)
  @Post()
  async createScreen(
    @Body() dto: CreateScreenDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.screensService.createScreen(dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.CinemaView)
  @Get(':screenId')
  async getScreen(@Param('screenId', new ParseUUIDPipe()) screenId: string) {
    const data = await this.screensService.getScreenById(screenId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.ScreenManage)
  @Patch(':screenId')
  async updateScreen(
    @Param('screenId', new ParseUUIDPipe()) screenId: string,
    @Body() dto: UpdateScreenDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.screensService.updateScreen(screenId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.ScreenManage)
  @Patch(':screenId/status')
  async updateScreenStatus(
    @Param('screenId', new ParseUUIDPipe()) screenId: string,
    @Body() dto: UpdateScreenStatusDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.screensService.updateScreenStatus(screenId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }
}
