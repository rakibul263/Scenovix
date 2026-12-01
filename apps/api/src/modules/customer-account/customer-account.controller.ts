import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post, Req } from '@nestjs/common';
import { RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RateLimit } from '../../common/decorators/rate-limit.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import { CustomerAccountService } from './customer-account.service';
import { CustomerChangePasswordDto, UpdateCustomerProfileDto } from './dto/customer-account.dto';

@Roles(RoleCode.Customer)
@Controller('customer/account')
export class CustomerAccountController {
  constructor(private readonly customerAccountService: CustomerAccountService) {}

  @Get('profile')
  async getProfile(@CurrentUser() user: AuthenticatedUserContext) {
    const data = await this.customerAccountService.getProfile(user.id);
    return {
      success: true,
      data,
    };
  }

  @Patch('profile')
  async updateProfile(
    @Body() dto: UpdateCustomerProfileDto,
    @CurrentUser() user: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.customerAccountService.updateProfile(user.id, dto, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @RateLimit({ limit: 5, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('change-password')
  async changePassword(
    @Body() dto: CustomerChangePasswordDto,
    @CurrentUser() user: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.customerAccountService.changePassword(user.id, user.sessionId, dto, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }
}
