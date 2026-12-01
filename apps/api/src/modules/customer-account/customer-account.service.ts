import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  and,
  eq,
  isNull,
  ne,
  refreshTokens,
  userCredentials,
  userProfiles,
  users,
  userSessions,
} from '@scenovix/database';
import type { CustomerProfileDto } from '@scenovix/shared';

import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import { PasswordService } from '../auth/password.service';
import type {
  CustomerChangePasswordDto,
  UpdateCustomerProfileDto,
} from './dto/customer-account.dto';

@Injectable()
export class CustomerAccountService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly passwordService: PasswordService,
    private readonly auditService: AuditService,
  ) {}

  async getProfile(userId: string): Promise<CustomerProfileDto> {
    const db = this.databaseService.getClient();
    const [row] = await db
      .select({
        id: users.id,
        email: users.email,
        phone: users.phone,
        status: users.status,
        emailVerifiedAt: users.emailVerifiedAt,
        createdAt: users.createdAt,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        displayName: userProfiles.displayName,
        preferredLanguage: userProfiles.preferredLanguage,
      })
      .from(users)
      .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(eq(users.id, userId))
      .limit(1);

    if (!row) {
      throw new NotFoundException('Customer account not found.');
    }

    return {
      id: row.id,
      email: row.email ?? null,
      phone: row.phone ?? null,
      status: row.status,
      firstName: row.firstName ?? '',
      lastName: row.lastName ?? '',
      displayName: row.displayName ?? null,
      preferredLanguage: row.preferredLanguage ?? 'en',
      emailVerifiedAt: row.emailVerifiedAt ? row.emailVerifiedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async updateProfile(
    userId: string,
    dto: UpdateCustomerProfileDto,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<CustomerProfileDto> {
    const db = this.databaseService.getClient();
    const firstName = dto.firstName.trim();
    const lastName = dto.lastName.trim();
    if (!firstName || !lastName) {
      throw new BadRequestException('First name and last name are required.');
    }

    const normalizedDisplayName = dto.displayName?.trim()
      ? dto.displayName.trim()
      : `${firstName} ${lastName}`;

    if (dto.phone !== undefined) {
      const normalizedPhone = dto.phone.trim() || null;
      if (normalizedPhone) {
        const [conflict] = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.phone, normalizedPhone), ne(users.id, userId)))
          .limit(1);
        if (conflict) {
          throw new ConflictException('Phone number is already registered to another account.');
        }
      }
      await db.update(users).set({ phone: normalizedPhone }).where(eq(users.id, userId));
    }

    const profileUpdates: {
      firstName: string;
      lastName: string;
      displayName: string;
      preferredLanguage?: string;
    } = {
      firstName,
      lastName,
      displayName: normalizedDisplayName,
    };

    if (dto.preferredLanguage?.trim()) {
      profileUpdates.preferredLanguage = dto.preferredLanguage.trim().toLowerCase();
    }

    await db
      .insert(userProfiles)
      .values({
        userId,
        firstName: profileUpdates.firstName,
        lastName: profileUpdates.lastName,
        displayName: profileUpdates.displayName,
        preferredLanguage: profileUpdates.preferredLanguage ?? 'en',
      })
      .onConflictDoUpdate({
        target: userProfiles.userId,
        set: profileUpdates,
      });

    await this.auditService.record({
      actorUserId: userId,
      action: 'CUSTOMER_PROFILE_UPDATED',
      resourceType: 'user_profile',
      resourceId: userId,
      afterState: {
        ...profileUpdates,
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return this.getProfile(userId);
  }

  async changePassword(
    userId: string,
    currentSessionId: string,
    dto: CustomerChangePasswordDto,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<{ message: string; revokedOtherSessionsCount: number }> {
    if (dto.newPassword !== dto.confirmNewPassword) {
      throw new BadRequestException('New passwords do not match.');
    }
    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException('New password must be different from your current password.');
    }

    const db = this.databaseService.getClient();
    const [cred] = await db
      .select({
        userId: userCredentials.userId,
        passwordHash: userCredentials.passwordHash,
      })
      .from(userCredentials)
      .where(eq(userCredentials.userId, userId))
      .limit(1);

    if (!cred) {
      throw new NotFoundException('Account credentials not found.');
    }

    const currentValid = await this.passwordService.verify(cred.passwordHash, dto.currentPassword);
    if (!currentValid) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const newHash = await this.passwordService.hash(dto.newPassword);
    const now = new Date();
    let revokedOtherSessionsCount = 0;

    await db.transaction(async (tx) => {
      await tx
        .update(userCredentials)
        .set({
          passwordHash: newHash,
          passwordUpdatedAt: now,
          failedLoginAttempts: 0,
          lockedUntil: null,
        })
        .where(eq(userCredentials.userId, userId));

      const revoked = await tx
        .update(userSessions)
        .set({
          revokedAt: now,
          revokedReason: 'PASSWORD_CHANGED',
        })
        .where(
          and(
            eq(userSessions.userId, userId),
            ne(userSessions.id, currentSessionId),
            isNull(userSessions.revokedAt),
          ),
        )
        .returning({ id: userSessions.id });

      revokedOtherSessionsCount = revoked.length;

      if (revoked.length > 0) {
        for (const s of revoked) {
          await tx
            .update(refreshTokens)
            .set({ revokedAt: now })
            .where(and(eq(refreshTokens.sessionId, s.id), isNull(refreshTokens.revokedAt)));
        }
      }
    });

    await this.auditService.record({
      actorUserId: userId,
      action: 'CUSTOMER_PASSWORD_CHANGED',
      resourceType: 'user',
      resourceId: userId,
      afterState: {
        revokedOtherSessionsCount,
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return {
      message: 'Your password has been updated.',
      revokedOtherSessionsCount,
    };
  }
}
