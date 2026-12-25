import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  and,
  emailVerificationTokens,
  employeeInvitationTokens,
  eq,
  gt,
  isNull,
  passwordResetTokens,
  refreshTokens,
  roles,
  sql,
  userCredentials,
  userProfiles,
  userRoles,
  users,
  userSessions,
} from '@scenovix/database';
import {
  AuthPortal,
  type AuthTokenResponse,
  EMPLOYEE_ROLE_CODES,
  RoleCode,
} from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import type { AuthConfiguration } from '../../config/auth.config';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  SessionsService,
} from '../sessions/sessions.service';
import { UsersService } from '../users/users.service';
import type {
  AcceptEmployeeInvitationDto,
  CustomerRegisterDto,
  LoginDto,
  ResetPasswordDto,
} from './dto/auth.dto';
import { JwtTokenService } from './jwt-token.service';
import { PasswordService } from './password.service';

export interface LoginIssueResult {
  response: AuthTokenResponse;
  refreshToken: string;
  refreshExpiresAt: Date;
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[0] ?? 'Customer';
  const lastName = parts.slice(1).join(' ') || '-';
  return { firstName, lastName };
}

function toSafeUserDto(user: AuthenticatedUserContext) {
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

@Injectable()
export class AuthService {
  // Precomputed dummy Argon2id-format hash string used to equalize timing when account doesn't exist
  private static readonly DUMMY_VERIFY_SECRET = 'scenovix-constant-time-dummy-password-check';

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly configService: ConfigService,
    private readonly usersService: UsersService,
    private readonly sessionsService: SessionsService,
    private readonly passwordService: PasswordService,
    private readonly jwtTokenService: JwtTokenService,
    private readonly auditService: AuditService,
  ) {}

  private get authCfg(): AuthConfiguration {
    return this.configService.getOrThrow<AuthConfiguration>('auth');
  }

  async registerCustomer(
    dto: CustomerRegisterDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match.');
    }

    const db = this.databaseService.getClient();
    const normalizedEmail = dto.email.trim().toLowerCase();
    const normalizedPhone = dto.phone?.trim() || null;

    const existingEmail = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${normalizedEmail}`)
      .limit(1);

    if (existingEmail.length > 0) {
      throw new ConflictException('An account with this email already exists.');
    }

    if (normalizedPhone) {
      const existingPhone = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.phone, normalizedPhone))
        .limit(1);

      if (existingPhone.length > 0) {
        throw new ConflictException('An account with this phone number already exists.');
      }
    }

    const [customerRole] = await db
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.code, RoleCode.Customer))
      .limit(1);

    if (!customerRole) {
      throw new InternalServerErrorException('CUSTOMER system role is not initialized.');
    }

    const passwordHash = await this.passwordService.hash(dto.password);
    const { firstName, lastName } = splitFullName(dto.fullName);
    const rawVerifyToken = generateOpaqueToken(32);
    const verifyTokenHash = hashOpaqueToken(rawVerifyToken);
    const verifyExpiresAt = new Date(
      Date.now() + this.authCfg.emailVerificationTtlHours * 60 * 60 * 1000,
    );

    const createdUserId = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(users)
        .values({
          email: normalizedEmail,
          phone: normalizedPhone,
          status: 'ACTIVE',
        })
        .returning({ id: users.id });

      const userId = created!.id;

      await tx.insert(userProfiles).values({
        userId,
        firstName,
        lastName,
        displayName: dto.fullName.trim(),
      });

      await tx.insert(userCredentials).values({
        userId,
        passwordHash,
        passwordAlgorithm: 'argon2id',
      });

      await tx.insert(userRoles).values({
        userId,
        roleId: customerRole.id,
        branchId: null,
      });

      await tx.insert(emailVerificationTokens).values({
        userId,
        email: normalizedEmail,
        tokenHash: verifyTokenHash,
        expiresAt: verifyExpiresAt,
      });

      return userId;
    });

    await this.auditService.record({
      actorUserId: createdUserId,
      action: 'CUSTOMER_REGISTERED',
      resourceType: 'user',
      resourceId: createdUserId,
      afterState: { email: normalizedEmail, role: RoleCode.Customer },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const context = await this.usersService.findAuthContextById(
      createdUserId,
      '',
      AuthPortal.Customer,
    );

    return {
      user: toSafeUserDto(context!),
      verificationRequired: true,
    };
  }

  async loginForPortal(
    dto: LoginDto,
    portal: AuthPortal,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<LoginIssueResult> {
    const db = this.databaseService.getClient();
    const record = await this.usersService.findLoginRecordByIdentifier(dto.identifier);

    if (!record) {
      // Constant-time mitigation against user enumeration
      await this.passwordService.hash(AuthService.DUMMY_VERIFY_SECRET);
      await this.auditService.record({
        action: 'LOGIN_FAILED',
        resourceType: 'auth',
        afterState: { portal, reason: 'UNKNOWN_IDENTIFIER' },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Invalid credentials.');
    }

    const now = new Date();
    if (record.lockedUntil && record.lockedUntil > now) {
      await this.auditService.record({
        actorUserId: record.id,
        action: 'LOGIN_BLOCKED_LOCKED',
        resourceType: 'user',
        resourceId: record.id,
        afterState: { portal },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Account is temporarily locked. Please try again later.');
    }

    const passwordValid = await this.passwordService.verify(record.passwordHash, dto.password);
    if (!passwordValid) {
      const nextAttempts = record.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= this.authCfg.maxFailedLoginAttempts;
      const lockedUntil = shouldLock
        ? new Date(Date.now() + this.authCfg.lockoutDurationMinutes * 60 * 1000)
        : null;

      await db
        .update(userCredentials)
        .set({
          failedLoginAttempts: nextAttempts,
          lockedUntil,
        })
        .where(eq(userCredentials.userId, record.id));

      await this.auditService.record({
        actorUserId: record.id,
        action: shouldLock ? 'LOGIN_LOCKED' : 'LOGIN_FAILED',
        resourceType: 'user',
        resourceId: record.id,
        afterState: { portal, failedLoginAttempts: nextAttempts },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      throw new UnauthorizedException('Invalid credentials.');
    }

    if (record.status !== 'ACTIVE') {
      await this.auditService.record({
        actorUserId: record.id,
        action: 'LOGIN_REJECTED_INACTIVE',
        resourceType: 'user',
        resourceId: record.id,
        afterState: { portal, status: record.status },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Account is inactive or suspended.');
    }

    const userContext = await this.usersService.findAuthContextById(record.id, '', portal);
    if (!userContext) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    this.assertPortalAuthorization(userContext, portal, meta);

    // Upgrade legacy hashes transparently and reset brute-force counters
    if (record.failedLoginAttempts > 0 || record.lockedUntil !== null) {
      await db
        .update(userCredentials)
        .set({ failedLoginAttempts: 0, lockedUntil: null })
        .where(eq(userCredentials.userId, record.id));
    }

    if (this.passwordService.needsRehash(record.passwordHash)) {
      const upgradedHash = await this.passwordService.hash(dto.password);
      await db
        .update(userCredentials)
        .set({
          passwordHash: upgradedHash,
          passwordAlgorithm: 'argon2id',
          passwordUpdatedAt: now,
        })
        .where(eq(userCredentials.userId, record.id));
    }

    const session = await this.sessionsService.createSession({
      userId: record.id,
      portal,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const [, access] = await Promise.all([
      db.update(users).set({ lastLoginAt: now }).where(eq(users.id, record.id)),
      this.jwtTokenService.signAccessToken({
        userId: record.id,
        sessionId: session.sessionId,
        tokenVersion: record.tokenVersion,
      }),
      this.auditService.record({
        actorUserId: record.id,
        action: 'LOGIN_SUCCESS',
        resourceType: 'session',
        resourceId: session.sessionId,
        afterState: { portal },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      }),
    ]);

    userContext.sessionId = session.sessionId;

    return {
      response: {
        accessToken: access.token,
        expiresInSeconds: access.expiresInSeconds,
        csrfToken: generateOpaqueToken(32),
        user: toSafeUserDto(userContext),
      },
      refreshToken: session.rawRefreshToken,
      refreshExpiresAt: session.expiresAt,
    };
  }

  private assertPortalAuthorization(
    user: AuthenticatedUserContext,
    portal: AuthPortal,
    meta: { ipAddress?: string; userAgent?: string },
  ): void {
    if (portal === AuthPortal.Admin) {
      if (!user.roles.includes(RoleCode.SuperAdmin)) {
        void this.auditService.record({
          actorUserId: user.id,
          action: 'ADMIN_LOGIN_DENIED',
          resourceType: 'user',
          resourceId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
        throw new ForbiddenException('Super Admin role is required for admin login.');
      }
      return;
    }

    if (portal === AuthPortal.Employee) {
      const hasEmployeeRole = user.roles.some((role) => EMPLOYEE_ROLE_CODES.includes(role));
      if (!hasEmployeeRole || user.assignedBranches.length === 0) {
        void this.auditService.record({
          actorUserId: user.id,
          action: 'EMPLOYEE_LOGIN_DENIED',
          resourceType: 'user',
          resourceId: user.id,
          afterState: {
            hasEmployeeRole,
            assignedBranchCount: user.assignedBranches.length,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
        throw new ForbiddenException(
          'Employee login requires an employee role and at least one active branch assignment.',
        );
      }
      return;
    }

    if (portal === AuthPortal.Customer && !user.roles.includes(RoleCode.Customer)) {
      throw new ForbiddenException('Customer account is required for customer login.');
    }
  }

  async refreshForPortal(
    rawRefreshToken: string | undefined,
    portal: AuthPortal,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<LoginIssueResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is required.');
    }

    const rotated = await this.sessionsService.rotateRefreshToken({
      rawRefreshToken,
      expectedPortal: portal,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const userContext = await this.usersService.findAuthContextById(
      rotated.userId,
      rotated.sessionId,
      portal,
    );

    if (!userContext || userContext.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is inactive.');
    }

    this.assertPortalAuthorization(userContext, portal, meta);

    const access = await this.jwtTokenService.signAccessToken({
      userId: userContext.id,
      sessionId: rotated.sessionId,
      tokenVersion: userContext.tokenVersion,
    });

    return {
      response: {
        accessToken: access.token,
        expiresInSeconds: access.expiresInSeconds,
        csrfToken: generateOpaqueToken(32),
        user: toSafeUserDto(userContext),
      },
      refreshToken: rotated.rawRefreshToken,
      refreshExpiresAt: rotated.expiresAt,
    };
  }

  async logoutByCookieOrSession(input: {
    rawRefreshToken?: string;
    user?: AuthenticatedUserContext;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    if (input.rawRefreshToken) {
      await this.sessionsService.revokeByRefreshToken(
        input.rawRefreshToken,
        'USER_LOGOUT',
        input.ipAddress,
        input.userAgent,
      );
      return;
    }

    if (input.user) {
      await this.sessionsService.revokeSession(
        input.user.sessionId,
        input.user.id,
        'USER_LOGOUT',
        input.ipAddress,
        input.userAgent,
      );
    }
  }

  async logoutAll(
    user: AuthenticatedUserContext,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<void> {
    await this.sessionsService.revokeAllUserSessions(
      user.id,
      'LOGOUT_ALL',
      meta.ipAddress,
      meta.userAgent,
    );
  }

  async forgotPassword(
    email: string,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<{ message: string }> {
    const db = this.databaseService.getClient();
    const normalizedEmail = email.trim().toLowerCase();

    const [user] = await db
      .select({ id: users.id, status: users.status })
      .from(users)
      .where(sql`lower(${users.email}) = ${normalizedEmail}`)
      .limit(1);

    if (user && user.status === 'ACTIVE') {
      const rawToken = generateOpaqueToken(32);
      const tokenHash = hashOpaqueToken(rawToken);
      const expiresAt = new Date(Date.now() + this.authCfg.passwordResetTtlMinutes * 60 * 1000);

      await db.insert(passwordResetTokens).values({
        userId: user.id,
        tokenHash,
        expiresAt,
      });

      await this.auditService.record({
        actorUserId: user.id,
        action: 'PASSWORD_RESET_REQUESTED',
        resourceType: 'user',
        resourceId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    }

    // Never reveal whether the email address exists
    return {
      message:
        'If an account with that email address exists, password reset instructions have been prepared.',
    };
  }

  async resetPassword(
    dto: ResetPasswordDto,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<{ message: string }> {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match.');
    }

    const db = this.databaseService.getClient();
    const tokenHash = hashOpaqueToken(dto.token.trim());
    const now = new Date();

    const [tokenRecord] = await db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.consumedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .limit(1);

    if (!tokenRecord) {
      throw new BadRequestException('Password reset token is invalid or has expired.');
    }

    const newHash = await this.passwordService.hash(dto.password);

    await db.transaction(async (tx) => {
      const updatedToken = await tx
        .update(passwordResetTokens)
        .set({ consumedAt: now })
        .where(
          and(eq(passwordResetTokens.id, tokenRecord.id), isNull(passwordResetTokens.consumedAt)),
        )
        .returning({ id: passwordResetTokens.id });

      if (updatedToken.length === 0) {
        throw new BadRequestException('Password reset token has already been used.');
      }

      await tx
        .update(userCredentials)
        .set({
          passwordHash: newHash,
          passwordAlgorithm: 'argon2id',
          passwordUpdatedAt: now,
          failedLoginAttempts: 0,
          lockedUntil: null,
        })
        .where(eq(userCredentials.userId, tokenRecord.userId));

      await tx
        .update(users)
        .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
        .where(eq(users.id, tokenRecord.userId));

      await tx
        .update(userSessions)
        .set({
          revokedAt: now,
          revokedReason: 'PASSWORD_RESET',
        })
        .where(and(eq(userSessions.userId, tokenRecord.userId), isNull(userSessions.revokedAt)));

      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(eq(refreshTokens.userId, tokenRecord.userId), isNull(refreshTokens.revokedAt)));
    });

    await this.auditService.record({
      actorUserId: tokenRecord.userId,
      action: 'PASSWORD_RESET_COMPLETED',
      resourceType: 'user',
      resourceId: tokenRecord.userId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      message: 'Password has been reset successfully. Please sign in with your new password.',
    };
  }

  async verifyEmail(
    rawToken: string,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<{ message: string }> {
    const db = this.databaseService.getClient();
    const tokenHash = hashOpaqueToken(rawToken.trim());
    const now = new Date();

    const [record] = await db
      .select()
      .from(emailVerificationTokens)
      .where(
        and(
          eq(emailVerificationTokens.tokenHash, tokenHash),
          isNull(emailVerificationTokens.consumedAt),
          gt(emailVerificationTokens.expiresAt, now),
        ),
      )
      .limit(1);

    if (!record) {
      throw new BadRequestException('Email verification token is invalid or has expired.');
    }

    await db.transaction(async (tx) => {
      const updated = await tx
        .update(emailVerificationTokens)
        .set({ consumedAt: now })
        .where(
          and(
            eq(emailVerificationTokens.id, record.id),
            isNull(emailVerificationTokens.consumedAt),
          ),
        )
        .returning({ id: emailVerificationTokens.id });

      if (updated.length === 0) {
        throw new BadRequestException('Email verification token has already been used.');
      }

      await tx
        .update(users)
        .set({
          emailVerifiedAt: now,
          status: 'ACTIVE',
        })
        .where(eq(users.id, record.userId));
    });

    await this.auditService.record({
      actorUserId: record.userId,
      action: 'EMAIL_VERIFIED',
      resourceType: 'user',
      resourceId: record.userId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { message: 'Email verified successfully.' };
  }

  async resendVerification(
    email: string,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<{ message: string }> {
    const db = this.databaseService.getClient();
    const normalizedEmail = email.trim().toLowerCase();

    const [user] = await db
      .select({
        id: users.id,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(users)
      .where(sql`lower(${users.email}) = ${normalizedEmail}`)
      .limit(1);

    if (user && !user.emailVerifiedAt) {
      const rawToken = generateOpaqueToken(32);
      const tokenHash = hashOpaqueToken(rawToken);
      const expiresAt = new Date(
        Date.now() + this.authCfg.emailVerificationTtlHours * 60 * 60 * 1000,
      );

      await db.insert(emailVerificationTokens).values({
        userId: user.id,
        email: normalizedEmail,
        tokenHash,
        expiresAt,
      });

      await this.auditService.record({
        actorUserId: user.id,
        action: 'EMAIL_VERIFICATION_RESENT',
        resourceType: 'user',
        resourceId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    }

    return {
      message: 'If your email is pending verification, a new verification token has been issued.',
    };
  }

  async acceptEmployeeInvitation(
    dto: AcceptEmployeeInvitationDto,
    meta: { ipAddress?: string; userAgent?: string },
  ): Promise<{ message: string }> {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match.');
    }

    const db = this.databaseService.getClient();
    const tokenHash = hashOpaqueToken(dto.token.trim());
    const now = new Date();

    const [invitation] = await db
      .select()
      .from(employeeInvitationTokens)
      .where(
        and(
          eq(employeeInvitationTokens.tokenHash, tokenHash),
          isNull(employeeInvitationTokens.consumedAt),
          gt(employeeInvitationTokens.expiresAt, now),
        ),
      )
      .limit(1);

    if (!invitation) {
      throw new BadRequestException('Invitation token is invalid or has expired.');
    }

    const newHash = await this.passwordService.hash(dto.password);

    await db.transaction(async (tx) => {
      const updatedInvite = await tx
        .update(employeeInvitationTokens)
        .set({ consumedAt: now })
        .where(
          and(
            eq(employeeInvitationTokens.id, invitation.id),
            isNull(employeeInvitationTokens.consumedAt),
          ),
        )
        .returning({ id: employeeInvitationTokens.id });

      if (updatedInvite.length === 0) {
        throw new BadRequestException('Invitation token has already been used.');
      }

      await tx
        .insert(userCredentials)
        .values({
          userId: invitation.userId,
          passwordHash: newHash,
          passwordAlgorithm: 'argon2id',
          passwordUpdatedAt: now,
        })
        .onConflictDoUpdate({
          target: userCredentials.userId,
          set: {
            passwordHash: newHash,
            passwordAlgorithm: 'argon2id',
            passwordUpdatedAt: now,
            failedLoginAttempts: 0,
            lockedUntil: null,
          },
        });

      await tx
        .update(users)
        .set({
          status: 'ACTIVE',
          emailVerifiedAt: now,
        })
        .where(eq(users.id, invitation.userId));
    });

    await this.auditService.record({
      actorUserId: invitation.userId,
      branchId: invitation.branchId,
      action: 'EMPLOYEE_INVITATION_ACCEPTED',
      resourceType: 'user',
      resourceId: invitation.userId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      message: 'Employee account activated successfully. You may now sign in.',
    };
  }
}
