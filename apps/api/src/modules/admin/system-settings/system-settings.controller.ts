import { Body, Controller, Get, Patch, Req } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../../common/interfaces/request-context.interface';
import { UpdateAdminProfileDto, UpdateSystemSettingsDto } from './dto/system-settings.dto';
import { SystemSettingsService } from './system-settings.service';

@Roles(RoleCode.SuperAdmin)
@Controller('admin')
export class SystemSettingsController {
  constructor(private readonly settingsService: SystemSettingsService) {}

  @Permissions(PermissionCode.SettingsView)
  @Get('settings')
  async getSettings() {
    const data = await this.settingsService.getSettings();
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SettingsManage)
  @Patch('settings')
  async updateSettings(
    @Body() dto: UpdateSystemSettingsDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.settingsService.updateSettings(dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Patch('profile')
  async updateProfile(
    @Body() dto: UpdateAdminProfileDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.settingsService.updateOwnProfile(actor.id, actor.sessionId, dto, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }
}
