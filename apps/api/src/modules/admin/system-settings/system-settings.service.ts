import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { and, eq, inArray, ne, systemSettings, userProfiles, users } from '@scenovix/database';
import { type AdminSystemSettingsDto, AuthPortal } from '@scenovix/shared';

import { DatabaseService } from '../../../database/database.service';
import { AuditService } from '../../audit/audit.service';
import { MailService } from '../../notifications/mail.service';
import { UsersService } from '../../users/users.service';
import { UpdateAdminProfileDto, UpdateSystemSettingsDto } from './dto/system-settings.dto';

const SETTING_KEYS = {
  general: 'platform.general',
  regional: 'platform.regional',
  platform: 'platform.rules',
  notifications: 'platform.notifications',
} as const;

const FORBIDDEN_SECRET_PATTERNS = [
  /password/i,
  /secret/i,
  /api[_-]?key/i,
  /private[_-]?key/i,
  /access[_-]?token/i,
  /refresh[_-]?token/i,
  /smtp[_-]?pass/i,
  /database[_-]?url/i,
];

function containsForbiddenSecretShape(value: unknown): boolean {
  if (value === null || value === undefined) {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some(containsForbiddenSecretShape);
  }
  if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_SECRET_PATTERNS.some((pattern) => pattern.test(k))) {
        return true;
      }
      if (containsForbiddenSecretShape(v)) {
        return true;
      }
    }
  }
  return false;
}

const DEFAULT_SETTINGS = {
  general: {
    platformName: 'Scenovix',
    platformLogoUrl: '',
    defaultTimezone: 'Asia/Dhaka',
    defaultCurrency: 'USD',
    defaultLanguage: 'en',
  },
  regional: {
    country: 'Bangladesh',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: '24h' as const,
    currencyDisplayFormat: '$0,0.00',
  },
  platform: {
    maintenanceMode: false,
    customerRegistrationEnabled: true,
    defaultHoldDurationSeconds: 300,
    maxSeatsPerBooking: 10,
  },
  notifications: {
    emailEnabled: true,
    bookingConfirmationEnabled: true,
    employeeInviteEnabled: true,
  },
};

@Injectable()
export class SystemSettingsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
    private readonly mailService: MailService,
    private readonly usersService: UsersService,
  ) {}

  async getSettings(): Promise<AdminSystemSettingsDto> {
    const db = this.databaseService.getClient();
    const rows = await db
      .select({
        key: systemSettings.key,
        value: systemSettings.value,
        updatedAt: systemSettings.updatedAt,
      })
      .from(systemSettings)
      .where(inArray(systemSettings.key, Object.values(SETTING_KEYS)));

    const byKey = new Map(rows.map((row) => [row.key, row]));
    const generalVal = (byKey.get(SETTING_KEYS.general)?.value ?? {}) as Partial<
      AdminSystemSettingsDto['general']
    >;
    const regionalVal = (byKey.get(SETTING_KEYS.regional)?.value ?? {}) as Partial<
      AdminSystemSettingsDto['regional']
    >;
    const platformVal = (byKey.get(SETTING_KEYS.platform)?.value ?? {}) as Partial<
      AdminSystemSettingsDto['platform']
    >;
    const notifVal = (byKey.get(SETTING_KEYS.notifications)?.value ?? {}) as Partial<
      AdminSystemSettingsDto['notifications']
    >;

    const latestUpdatedAt =
      rows.length > 0
        ? new Date(Math.max(...rows.map((r) => r.updatedAt.getTime()))).toISOString()
        : null;

    const providerConfigured = this.mailService.isConfigured();

    return {
      general: {
        ...DEFAULT_SETTINGS.general,
        ...generalVal,
      },
      regional: {
        ...DEFAULT_SETTINGS.regional,
        ...regionalVal,
      },
      platform: {
        ...DEFAULT_SETTINGS.platform,
        ...platformVal,
      },
      notifications: {
        emailEnabled: notifVal.emailEnabled ?? DEFAULT_SETTINGS.notifications.emailEnabled,
        bookingConfirmationEnabled:
          notifVal.bookingConfirmationEnabled ??
          DEFAULT_SETTINGS.notifications.bookingConfirmationEnabled,
        employeeInviteEnabled:
          notifVal.employeeInviteEnabled ?? DEFAULT_SETTINGS.notifications.employeeInviteEnabled,
        providerConfigured,
        providerStatus: providerConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      },
      updatedAt: latestUpdatedAt,
    };
  }

  async updateSettings(
    dto: UpdateSystemSettingsDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminSystemSettingsDto> {
    if (containsForbiddenSecretShape(dto)) {
      throw new BadRequestException(
        'Secrets, credentials, and private tokens must not be stored in system settings.',
      );
    }

    const before = await this.getSettings();
    const db = this.databaseService.getClient();

    const entries: Array<{
      key: string;
      value: Record<string, unknown>;
      description: string;
      isPublic: boolean;
    }> = [
      {
        key: SETTING_KEYS.general,
        value: {
          platformName: dto.general.platformName.trim(),
          platformLogoUrl: dto.general.platformLogoUrl?.trim() ?? '',
          defaultTimezone: dto.general.defaultTimezone.trim(),
          defaultCurrency: dto.general.defaultCurrency.trim().toUpperCase(),
          defaultLanguage: dto.general.defaultLanguage.trim().toLowerCase(),
        },
        description: 'General platform branding and defaults',
        isPublic: true,
      },
      {
        key: SETTING_KEYS.regional,
        value: {
          country: dto.regional.country.trim(),
          dateFormat: dto.regional.dateFormat.trim(),
          timeFormat: dto.regional.timeFormat,
          currencyDisplayFormat: dto.regional.currencyDisplayFormat.trim(),
        },
        description: 'Regional formatting preferences',
        isPublic: true,
      },
      {
        key: SETTING_KEYS.platform,
        value: {
          maintenanceMode: dto.platform.maintenanceMode,
          customerRegistrationEnabled: dto.platform.customerRegistrationEnabled,
          defaultHoldDurationSeconds: dto.platform.defaultHoldDurationSeconds,
          maxSeatsPerBooking: dto.platform.maxSeatsPerBooking,
        },
        description: 'Operational platform rules and booking limits',
        isPublic: false,
      },
      {
        key: SETTING_KEYS.notifications,
        value: {
          emailEnabled: dto.notifications.emailEnabled,
          bookingConfirmationEnabled: dto.notifications.bookingConfirmationEnabled,
          employeeInviteEnabled: dto.notifications.employeeInviteEnabled,
        },
        description: 'Non-secret notification behavior switches',
        isPublic: false,
      },
    ];

    await db.transaction(async (tx) => {
      for (const entry of entries) {
        await tx
          .insert(systemSettings)
          .values({
            key: entry.key,
            value: entry.value,
            valueType: 'json',
            description: entry.description,
            isPublic: entry.isPublic,
            updatedBy: actorUserId,
          })
          .onConflictDoUpdate({
            target: systemSettings.key,
            set: {
              value: entry.value,
              description: entry.description,
              isPublic: entry.isPublic,
              updatedBy: actorUserId,
              updatedAt: new Date(),
            },
          });
      }
    });

    const after = await this.getSettings();

    await this.auditService.record({
      actorUserId,
      action: 'ADMIN_SYSTEM_SETTINGS_UPDATED',
      resourceType: 'system_settings',
      beforeState: {
        general: before.general,
        regional: before.regional,
        platform: before.platform,
        notifications: before.notifications,
      },
      afterState: {
        general: after.general,
        regional: after.regional,
        platform: after.platform,
        notifications: after.notifications,
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return after;
  }

  async updateOwnProfile(
    actorUserId: string,
    sessionId: string,
    dto: UpdateAdminProfileDto,
    context?: { ipAddress?: string; userAgent?: string },
  ) {
    const db = this.databaseService.getClient();

    if (dto.phone !== undefined) {
      const normalizedPhone = dto.phone.trim() || null;
      if (normalizedPhone) {
        const [conflict] = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.phone, normalizedPhone), ne(users.id, actorUserId)))
          .limit(1);
        if (conflict) {
          throw new ConflictException('Phone number is already used by another user.');
        }
      }

      await db.update(users).set({ phone: normalizedPhone }).where(eq(users.id, actorUserId));
    }

    const profileUpdates: Record<string, string | null> = {};
    if (dto.firstName !== undefined) {
      profileUpdates.firstName = dto.firstName.trim();
    }
    if (dto.lastName !== undefined) {
      profileUpdates.lastName = dto.lastName.trim();
    }
    if (dto.displayName !== undefined) {
      profileUpdates.displayName = dto.displayName.trim() || null;
    }
    if (dto.preferredLanguage !== undefined) {
      profileUpdates.preferredLanguage = dto.preferredLanguage.trim().toLowerCase();
    }

    if (Object.keys(profileUpdates).length > 0) {
      await db.update(userProfiles).set(profileUpdates).where(eq(userProfiles.userId, actorUserId));
    }

    await this.auditService.record({
      actorUserId,
      action: 'ADMIN_PROFILE_UPDATED',
      resourceType: 'user_profile',
      resourceId: actorUserId,
      afterState: {
        ...profileUpdates,
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    const contextUser = await this.usersService.findAuthContextById(
      actorUserId,
      sessionId,
      AuthPortal.Admin,
    );
    return contextUser;
  }
}
