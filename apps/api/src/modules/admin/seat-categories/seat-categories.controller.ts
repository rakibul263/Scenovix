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
  CreateSeatCategoryDto,
  UpdateSeatCategoryDto,
  UpdateSeatCategoryStatusDto,
} from './dto/seat-categories.dto';
import { SeatCategoriesService } from './seat-categories.service';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/seat-categories')
export class SeatCategoriesController {
  constructor(private readonly categoriesService: SeatCategoriesService) {}

  @Permissions(PermissionCode.SeatingView)
  @Get()
  async listCategories(@Query('includeInactive') includeInactive?: string) {
    const include = includeInactive !== 'false';
    const data = await this.categoriesService.listCategories(include);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SeatingManage)
  @Post()
  async createCategory(
    @Body() dto: CreateSeatCategoryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.categoriesService.createCategory(dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SeatingManage)
  @Patch(':categoryId')
  async updateCategory(
    @Param('categoryId', new ParseUUIDPipe()) categoryId: string,
    @Body() dto: UpdateSeatCategoryDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.categoriesService.updateCategory(categoryId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SeatingManage)
  @Patch(':categoryId/status')
  async updateCategoryStatus(
    @Param('categoryId', new ParseUUIDPipe()) categoryId: string,
    @Body() dto: UpdateSeatCategoryStatusDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.categoriesService.updateCategoryStatus(categoryId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }
}
