import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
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
import { PublishLayoutDto, SaveLayoutDraftDto } from './dto/seat-layouts.dto';
import { SeatLayoutsService } from './seat-layouts.service';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/screens/:screenId/layout')
export class SeatLayoutsController {
  constructor(private readonly layoutsService: SeatLayoutsService) {}

  @Permissions(PermissionCode.SeatingView)
  @Get()
  async getWorkspace(@Param('screenId', new ParseUUIDPipe()) screenId: string) {
    const data = await this.layoutsService.getLayoutWorkspace(screenId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SeatingManage)
  @Put('draft')
  async saveDraft(
    @Param('screenId', new ParseUUIDPipe()) screenId: string,
    @Body() dto: SaveLayoutDraftDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.layoutsService.saveDraft(screenId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SeatingView)
  @Get('validate')
  async validateLayout(
    @Param('screenId', new ParseUUIDPipe()) screenId: string,
    @Query('versionId') versionId?: string,
  ) {
    const data = await this.layoutsService.validateLayout(screenId, versionId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SeatingManage)
  @HttpCode(HttpStatus.OK)
  @Post('publish')
  async publishLayout(
    @Param('screenId', new ParseUUIDPipe()) screenId: string,
    @Body() dto: PublishLayoutDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.layoutsService.publishLayout(screenId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SeatingView)
  @Get('versions')
  async listVersions(@Param('screenId', new ParseUUIDPipe()) screenId: string) {
    const data = await this.layoutsService.listVersions(screenId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SeatingView)
  @Get('versions/:versionId')
  async getVersionSnapshot(
    @Param('screenId', new ParseUUIDPipe()) screenId: string,
    @Param('versionId', new ParseUUIDPipe()) versionId: string,
  ) {
    const data = await this.layoutsService.getVersionSnapshot(screenId, versionId);
    return {
      success: true,
      data,
    };
  }
}
