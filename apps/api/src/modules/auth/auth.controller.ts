import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthPortal, EMPLOYEE_ROLE_CODES, RoleCode } from '@scenovix/shared';
import type { Response } from 'express';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { RateLimit } from '../../common/decorators/rate-limit.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CsrfGuard } from '../../common/guards/csrf.guard';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import type { AuthConfiguration } from '../../config/auth.config';
import { AuthService, type LoginIssueResult } from './auth.service';
import {
  AcceptEmployeeInvitationDto,
  CustomerRegisterDto,
  ForgotPasswordDto,
  LoginDto,
  ResendVerificationDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './dto/auth.dto';

function getSafeUserPayload(user: AuthenticatedUserContext) {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    status: user.status,
    firstName: user.firstName,
    lastName: user.lastName,
    displayName: user.displayName,
    emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
    roles: user.roles,
    permissions: user.permissions,
    assignedBranches: user.assignedBranches,
    sessionId: user.sessionId,
    portal: user.portal,
  };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  private get authCfg(): AuthConfiguration {
    return this.configService.getOrThrow<AuthConfiguration>('auth');
  }

  private setAuthCookies(res: Response, issued: LoginIssueResult): void {
    const cfg = this.authCfg;

    res.cookie(cfg.refreshCookieName, issued.refreshToken, {
      httpOnly: true,
      secure: cfg.cookieSecure,
      sameSite: cfg.cookieSameSite,
      domain: cfg.cookieDomain,
      path: cfg.cookiePath,
      expires: issued.refreshExpiresAt,
    });

    res.cookie(cfg.csrfCookieName, issued.response.csrfToken, {
      httpOnly: false,
      secure: cfg.cookieSecure,
      sameSite: cfg.cookieSameSite,
      domain: cfg.cookieDomain,
      path: '/',
      expires: issued.refreshExpiresAt,
    });
  }

  private clearAuthCookies(res: Response): void {
    const cfg = this.authCfg;

    res.clearCookie(cfg.refreshCookieName, {
      httpOnly: true,
      secure: cfg.cookieSecure,
      sameSite: cfg.cookieSameSite,
      domain: cfg.cookieDomain,
      path: cfg.cookiePath,
    });

    res.clearCookie(cfg.csrfCookieName, {
      httpOnly: false,
      secure: cfg.cookieSecure,
      sameSite: cfg.cookieSameSite,
      domain: cfg.cookieDomain,
      path: '/',
    });
  }

  private extractRefreshCookie(req: RequestWithAuth): string | undefined {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    return cookies[this.authCfg.refreshCookieName];
  }

  // ---------------------------------------------------------------------------
  // Customer Auth
  // ---------------------------------------------------------------------------

  @Public()
  @RateLimit({ limit: 10, ttlSeconds: 60 })
  @Post('customer/register')
  async customerRegister(@Body() dto: CustomerRegisterDto, @Req() req: RequestWithAuth) {
    const data = await this.authService.registerCustomer(dto, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Public()
  @RateLimit({ limit: 10, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('customer/login')
  async customerLogin(
    @Body() dto: LoginDto,
    @Req() req: RequestWithAuth,
    @Res({ passthrough: true }) res: Response,
  ) {
    const issued = await this.authService.loginForPortal(dto, AuthPortal.Customer, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    this.setAuthCookies(res, issued);
    return {
      success: true,
      data: issued.response,
    };
  }

  @Public()
  @UseGuards(CsrfGuard)
  @HttpCode(HttpStatus.OK)
  @Post('customer/refresh')
  async customerRefresh(@Req() req: RequestWithAuth, @Res({ passthrough: true }) res: Response) {
    const issued = await this.authService.refreshForPortal(
      this.extractRefreshCookie(req),
      AuthPortal.Customer,
      {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    this.setAuthCookies(res, issued);
    return {
      success: true,
      data: issued.response,
    };
  }

  @Public()
  @UseGuards(CsrfGuard)
  @HttpCode(HttpStatus.OK)
  @Post('customer/logout')
  async customerLogout(@Req() req: RequestWithAuth, @Res({ passthrough: true }) res: Response) {
    await this.authService.logoutByCookieOrSession({
      rawRefreshToken: this.extractRefreshCookie(req),
      user: req.user,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    this.clearAuthCookies(res);
    return {
      success: true,
      message: 'Logged out successfully.',
    };
  }

  @Roles(RoleCode.Customer)
  @Get('customer/me')
  customerMe(@CurrentUser() user: AuthenticatedUserContext) {
    return {
      success: true,
      data: getSafeUserPayload(user),
    };
  }

  // ---------------------------------------------------------------------------
  // Admin Auth
  // ---------------------------------------------------------------------------

  @Public()
  @RateLimit({ limit: 8, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('admin/login')
  async adminLogin(
    @Body() dto: LoginDto,
    @Req() req: RequestWithAuth,
    @Res({ passthrough: true }) res: Response,
  ) {
    const issued = await this.authService.loginForPortal(dto, AuthPortal.Admin, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    this.setAuthCookies(res, issued);
    return {
      success: true,
      data: issued.response,
    };
  }

  @Public()
  @UseGuards(CsrfGuard)
  @HttpCode(HttpStatus.OK)
  @Post('admin/refresh')
  async adminRefresh(@Req() req: RequestWithAuth, @Res({ passthrough: true }) res: Response) {
    const issued = await this.authService.refreshForPortal(
      this.extractRefreshCookie(req),
      AuthPortal.Admin,
      {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    this.setAuthCookies(res, issued);
    return {
      success: true,
      data: issued.response,
    };
  }

  @Public()
  @UseGuards(CsrfGuard)
  @HttpCode(HttpStatus.OK)
  @Post('admin/logout')
  async adminLogout(@Req() req: RequestWithAuth, @Res({ passthrough: true }) res: Response) {
    await this.authService.logoutByCookieOrSession({
      rawRefreshToken: this.extractRefreshCookie(req),
      user: req.user,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    this.clearAuthCookies(res);
    return {
      success: true,
      message: 'Admin logged out successfully.',
    };
  }

  @Roles(RoleCode.SuperAdmin)
  @Get('admin/me')
  adminMe(@CurrentUser() user: AuthenticatedUserContext) {
    return {
      success: true,
      data: getSafeUserPayload(user),
    };
  }

  // ---------------------------------------------------------------------------
  // Employee Auth
  // ---------------------------------------------------------------------------

  @Public()
  @RateLimit({ limit: 10, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('employee/login')
  async employeeLogin(
    @Body() dto: LoginDto,
    @Req() req: RequestWithAuth,
    @Res({ passthrough: true }) res: Response,
  ) {
    const issued = await this.authService.loginForPortal(dto, AuthPortal.Employee, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    this.setAuthCookies(res, issued);
    return {
      success: true,
      data: issued.response,
    };
  }

  @Public()
  @UseGuards(CsrfGuard)
  @HttpCode(HttpStatus.OK)
  @Post('employee/refresh')
  async employeeRefresh(@Req() req: RequestWithAuth, @Res({ passthrough: true }) res: Response) {
    const issued = await this.authService.refreshForPortal(
      this.extractRefreshCookie(req),
      AuthPortal.Employee,
      {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    this.setAuthCookies(res, issued);
    return {
      success: true,
      data: issued.response,
    };
  }

  @Public()
  @UseGuards(CsrfGuard)
  @HttpCode(HttpStatus.OK)
  @Post('employee/logout')
  async employeeLogout(@Req() req: RequestWithAuth, @Res({ passthrough: true }) res: Response) {
    await this.authService.logoutByCookieOrSession({
      rawRefreshToken: this.extractRefreshCookie(req),
      user: req.user,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    this.clearAuthCookies(res);
    return {
      success: true,
      message: 'Employee logged out successfully.',
    };
  }

  @Roles(...EMPLOYEE_ROLE_CODES)
  @Get('employee/me')
  employeeMe(@CurrentUser() user: AuthenticatedUserContext) {
    return {
      success: true,
      data: getSafeUserPayload(user),
    };
  }

  // ---------------------------------------------------------------------------
  // Shared Auth
  // ---------------------------------------------------------------------------

  @UseGuards(CsrfGuard)
  @HttpCode(HttpStatus.OK)
  @Post('logout-all')
  async logoutAll(
    @CurrentUser() user: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logoutAll(user, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    this.clearAuthCookies(res);
    return {
      success: true,
      message: 'All active sessions have been revoked.',
    };
  }

  @Public()
  @RateLimit({ limit: 5, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: RequestWithAuth) {
    const result = await this.authService.forgotPassword(dto.email, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      ...result,
    };
  }

  @Public()
  @RateLimit({ limit: 5, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto, @Req() req: RequestWithAuth) {
    const result = await this.authService.resetPassword(dto, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      ...result,
    };
  }

  @Public()
  @RateLimit({ limit: 10, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('verify-email')
  async verifyEmail(@Body() dto: VerifyEmailDto, @Req() req: RequestWithAuth) {
    const result = await this.authService.verifyEmail(dto.token, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      ...result,
    };
  }

  @Public()
  @RateLimit({ limit: 5, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('resend-verification')
  async resendVerification(@Body() dto: ResendVerificationDto, @Req() req: RequestWithAuth) {
    const result = await this.authService.resendVerification(dto.email, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      ...result,
    };
  }

  @Public()
  @RateLimit({ limit: 10, ttlSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @Post('employee/accept-invitation')
  async acceptEmployeeInvitation(
    @Body() dto: AcceptEmployeeInvitationDto,
    @Req() req: RequestWithAuth,
  ) {
    const result = await this.authService.acceptEmployeeInvitation(dto, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      ...result,
    };
  }
}
