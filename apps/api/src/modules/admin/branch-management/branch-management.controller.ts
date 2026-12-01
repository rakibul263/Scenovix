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
import { BranchManagementService } from './branch-management.service';
import {
  CreateBranchDto,
  ListBranchesQueryDto,
  UpdateBranchDto,
  UpdateBranchStatusDto,
} from './dto/branch-management.dto';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/branches')
export class BranchManagementController {
  constructor(private readonly branchService: BranchManagementService) {}

  @Permissions(PermissionCode.BranchView)
  @Get()
  async listBranches(@Query() query: ListBranchesQueryDto) {
    const data = await this.branchService.listBranches(query);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.BranchCreate)
  @Post()
  async createBranch(
    @Body() dto: CreateBranchDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.branchService.createBranch(dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.BranchView)
  @Get(':branchId')
  async getBranch(@Param('branchId', new ParseUUIDPipe()) branchId: string) {
    const data = await this.branchService.getBranchById(branchId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.BranchUpdate)
  @Patch(':branchId')
  async updateBranch(
    @Param('branchId', new ParseUUIDPipe()) branchId: string,
    @Body() dto: UpdateBranchDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.branchService.updateBranch(branchId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.BranchManage)
  @Patch(':branchId/status')
  async updateBranchStatus(
    @Param('branchId', new ParseUUIDPipe()) branchId: string,
    @Body() dto: UpdateBranchStatusDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.branchService.updateBranchStatus(branchId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }
}
