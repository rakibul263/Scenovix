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
  CreateEmployeeDto,
  ListEmployeesQueryDto,
  ResetEmployeePasswordDto,
  UpdateEmployeeBranchAssignmentsDto,
  UpdateEmployeeDto,
  UpdateEmployeeRolesDto,
  UpdateEmployeeStatusDto,
} from './dto/employee-management.dto';
import { EmployeeManagementService } from './employee-management.service';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/employees')
export class EmployeeManagementController {
  constructor(private readonly employeeService: EmployeeManagementService) {}

  @Permissions(PermissionCode.EmployeeView)
  @Get()
  async listEmployees(@Query() query: ListEmployeesQueryDto) {
    const data = await this.employeeService.listEmployees(query);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.EmployeeCreate)
  @Post()
  async createEmployee(
    @Body() dto: CreateEmployeeDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.employeeService.createEmployee(dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.EmployeeView)
  @Get(':employeeId')
  async getEmployee(@Param('employeeId', new ParseUUIDPipe()) employeeId: string) {
    const data = await this.employeeService.getEmployeeById(employeeId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.EmployeeUpdate)
  @Patch(':employeeId')
  async updateEmployee(
    @Param('employeeId', new ParseUUIDPipe()) employeeId: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.employeeService.updateEmployee(employeeId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.EmployeeDeactivate)
  @Patch(':employeeId/status')
  async updateEmployeeStatus(
    @Param('employeeId', new ParseUUIDPipe()) employeeId: string,
    @Body() dto: UpdateEmployeeStatusDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.employeeService.updateEmployeeStatus(employeeId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.EmployeeAssignBranch)
  @Patch(':employeeId/branch-assignments')
  async updateBranchAssignments(
    @Param('employeeId', new ParseUUIDPipe()) employeeId: string,
    @Body() dto: UpdateEmployeeBranchAssignmentsDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.employeeService.updateBranchAssignments(employeeId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.EmployeeAssignRole)
  @Patch(':employeeId/roles')
  async updateEmployeeRoles(
    @Param('employeeId', new ParseUUIDPipe()) employeeId: string,
    @Body() dto: UpdateEmployeeRolesDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.employeeService.updateEmployeeRoles(employeeId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.EmployeeUpdate)
  @Patch(':employeeId/password')
  async resetEmployeePassword(
    @Param('employeeId', new ParseUUIDPipe()) employeeId: string,
    @Body() dto: ResetEmployeePasswordDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.employeeService.resetEmployeePassword(employeeId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }
}
