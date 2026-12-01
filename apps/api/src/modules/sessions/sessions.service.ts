import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { Injectable, NotFoundException, Optional, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  and,
  desc,
  eq,
  gt,
  isNull,
  refreshTokens,
  sql,
  users,
  userSessions,
} from '@scenovix/database';
import type { AuthPortal, AuthSessionDto } from '@scenovix/shared';

import type { AuthConfiguration } from '../../config/auth.config';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import { RealtimeConnectionRegistry } from '../realtime/realtime-connection-registry.service';

export interface IssuedSessionTokens {
  sessionId: string;
  rawRefreshToken: string;
  expiresAt: Date;
}

export interface RotatedSessionResult {
  userId: string;
  sessionId: string;
  portal: AuthPortal;
  rawRefreshToken: string;
  expiresAt: Date;
}

export function hashOpaqueToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(bytes = 48): string {
  return randomBytes(bytes).toString('base64url');
}

@Injectable()
export class SessionsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    @Optional() private readonly realtimeConnectionRegistry?: RealtimeConnectionRegistry,
  ) {}

  private get authCfg(): AuthConfiguration {
    return this.configService.getOrThrow<AuthConfiguration>('auth');
  }

  async createSession(input: {
    userId: string;
    portal: AuthPortal;
    ipAddress?: string;
    userAgent?: string;
    deviceInfo?: string;
  }): Promise<IssuedSessionTokens> {
    const db = this.databaseService.getClient();
    const expiresAt = new Date(Date.now() + this.authCfg.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
    const rawRefreshToken = generateOpaqueToken(48);
    const tokenHash = hashOpaqueToken(rawRefreshToken);
    const tokenFamilyId = randomUUID();

    const sessionId = await db.transaction(async (tx) => {
      const [session] = await tx
        .insert(userSessions)
        .values({
          userId: input.userId,
          portal: input.portal,
          ipAddress: input.ipAddress ?? null,
          userAgent: input.userAgent ?? null,
          deviceInfo: input.deviceInfo ?? null,
          expiresAt,
        })
        .returning({ id: userSessions.id });

      await tx.insert(refreshTokens).values({
        sessionId: session!.id,
        userId: input.userId,
        tokenHash,
        tokenFamilyId,
        ipAddress: input.ipAddress ?? null,
        deviceInfo: input.deviceInfo ?? null,
        expiresAt,
      });

      return session!.id;
    });

    return {
      sessionId,
      rawRefreshToken,
      expiresAt,
    };
  }

  async getActiveSession(
    sessionId: string,
    userId: string,
  ): Promise<{ id: string; portal: AuthPortal } | null> {
    const db = this.databaseService.getClient();
    const now = new Date();

    const [session] = await db
      .select({ id: userSessions.id, portal: userSessions.portal })
      .from(userSessions)
      .where(
        and(
          eq(userSessions.id, sessionId),
          eq(userSessions.userId, userId),
          isNull(userSessions.revokedAt),
          gt(userSessions.expiresAt, now),
        ),
      )
      .limit(1);

    if (!session) {
      return null;
    }

    return { id: session.id, portal: session.portal as AuthPortal };
  }

  async rotateRefreshToken(input: {
    rawRefreshToken: string;
    expectedPortal: AuthPortal;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<RotatedSessionResult> {
    const db = this.databaseService.getClient();
    const tokenHash = hashOpaqueToken(input.rawRefreshToken);
    const now = new Date();

    const [existing] = await db
      .select({
        tokenId: refreshTokens.id,
        sessionId: refreshTokens.sessionId,
        userId: refreshTokens.userId,
        tokenFamilyId: refreshTokens.tokenFamilyId,
        tokenExpiresAt: refreshTokens.expiresAt,
        tokenRevokedAt: refreshTokens.revokedAt,
        sessionPortal: userSessions.portal,
        sessionRevokedAt: userSessions.revokedAt,
        sessionExpiresAt: userSessions.expiresAt,
        userStatus: users.status,
      })
      .from(refreshTokens)
      .innerJoin(userSessions, eq(userSessions.id, refreshTokens.sessionId))
      .innerJoin(users, eq(users.id, refreshTokens.userId))
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);

    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token.');
    }

    // Reuse detection: if an already-revoked token is replayed, revoke the whole token family & session
    if (existing.tokenRevokedAt !== null) {
      await db.transaction(async (tx) => {
        await tx
          .update(refreshTokens)
          .set({ revokedAt: now })
          .where(
            and(
              eq(refreshTokens.tokenFamilyId, existing.tokenFamilyId),
              isNull(refreshTokens.revokedAt),
            ),
          );

        await tx
          .update(userSessions)
          .set({
            revokedAt: now,
            revokedReason: 'REFRESH_TOKEN_REUSE_DETECTED',
          })
          .where(and(eq(userSessions.id, existing.sessionId), isNull(userSessions.revokedAt)));
      });

      await this.auditService.record({
        actorUserId: existing.userId,
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        resourceType: 'session',
        resourceId: existing.sessionId,
        afterState: { tokenFamilyId: existing.tokenFamilyId },
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      });

      throw new UnauthorizedException('Refresh token reuse detected. Session has been revoked.');
    }

    if (
      existing.tokenExpiresAt <= now ||
      existing.sessionRevokedAt !== null ||
      existing.sessionExpiresAt <= now ||
      existing.userStatus !== 'ACTIVE' ||
      existing.sessionPortal !== input.expectedPortal
    ) {
      throw new UnauthorizedException('Refresh session is expired, revoked, or inactive.');
    }

    const newRawToken = generateOpaqueToken(48);
    const newTokenHash = hashOpaqueToken(newRawToken);
    const newExpiresAt = new Date(
      Date.now() + this.authCfg.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
    );

    const rotated = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(refreshTokens)
        .values({
          sessionId: existing.sessionId,
          userId: existing.userId,
          tokenHash: newTokenHash,
          tokenFamilyId: existing.tokenFamilyId,
          ipAddress: input.ipAddress ?? null,
          expiresAt: newExpiresAt,
        })
        .returning({ id: refreshTokens.id });

      const updated = await tx
        .update(refreshTokens)
        .set({
          revokedAt: now,
          replacedByTokenId: inserted!.id,
        })
        .where(and(eq(refreshTokens.id, existing.tokenId), isNull(refreshTokens.revokedAt)))
        .returning({ id: refreshTokens.id });

      if (updated.length === 0) {
        throw new UnauthorizedException('Concurrent refresh token replay detected.');
      }

      await tx
        .update(userSessions)
        .set({ lastActiveAt: now })
        .where(eq(userSessions.id, existing.sessionId));

      return inserted!.id;
    });

    if (!rotated) {
      throw new UnauthorizedException('Failed to rotate refresh token.');
    }

    return {
      userId: existing.userId,
      sessionId: existing.sessionId,
      portal: existing.sessionPortal as AuthPortal,
      rawRefreshToken: newRawToken,
      expiresAt: newExpiresAt,
    };
  }

  async revokeByRefreshToken(
    rawRefreshToken: string,
    reason = 'USER_LOGOUT',
    ipAddress?: string,
    userAgent?: string,
  ): Promise<string | null> {
    const db = this.databaseService.getClient();
    const tokenHash = hashOpaqueToken(rawRefreshToken);

    const [row] = await db
      .select({
        sessionId: refreshTokens.sessionId,
        userId: refreshTokens.userId,
        sessionRevokedAt: userSessions.revokedAt,
      })
      .from(refreshTokens)
      .innerJoin(userSessions, eq(userSessions.id, refreshTokens.sessionId))
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);

    if (!row || row.sessionRevokedAt !== null) {
      return row?.userId ?? null;
    }

    await this.revokeSession(row.sessionId, row.userId, reason, ipAddress, userAgent);
    return row.userId;
  }

  async revokeSession(
    sessionId: string,
    userId: string,
    reason = 'SESSION_REVOKED',
    ipAddress?: string,
    userAgent?: string,
  ): Promise<void> {
    const db = this.databaseService.getClient();
    const now = new Date();

    const [revoked] = await db.transaction(async (tx) => {
      const updated = await tx
        .update(userSessions)
        .set({
          revokedAt: now,
          revokedReason: reason,
        })
        .where(
          and(
            eq(userSessions.id, sessionId),
            eq(userSessions.userId, userId),
            isNull(userSessions.revokedAt),
          ),
        )
        .returning({ id: userSessions.id });

      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(eq(refreshTokens.sessionId, sessionId), isNull(refreshTokens.revokedAt)));

      return updated;
    });

    if (!revoked) {
      throw new NotFoundException('Active session not found.');
    }

    this.realtimeConnectionRegistry?.disconnectSession(
      sessionId,
      reason === 'USER_LOGOUT' ? 'You have logged out.' : 'Session has been revoked.',
    );

    await this.auditService.record({
      actorUserId: userId,
      action: reason === 'USER_LOGOUT' ? 'USER_LOGOUT' : 'SESSION_REVOKED',
      resourceType: 'session',
      resourceId: sessionId,
      afterState: { reason },
      ipAddress,
      userAgent,
    });
  }

  async revokeAllUserSessions(
    userId: string,
    reason = 'LOGOUT_ALL',
    ipAddress?: string,
    userAgent?: string,
  ): Promise<void> {
    const db = this.databaseService.getClient();
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
        .where(eq(users.id, userId));

      await tx
        .update(userSessions)
        .set({
          revokedAt: now,
          revokedReason: reason,
        })
        .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt)));

      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
    });

    this.realtimeConnectionRegistry?.disconnectUser(userId, 'All active sessions were signed out.');

    await this.auditService.record({
      actorUserId: userId,
      action: reason,
      resourceType: 'user',
      resourceId: userId,
      ipAddress,
      userAgent,
    });
  }

  async listUserSessions(userId: string, currentSessionId: string): Promise<AuthSessionDto[]> {
    const db = this.databaseService.getClient();
    const now = new Date();

    const rows = await db
      .select()
      .from(userSessions)
      .where(
        and(
          eq(userSessions.userId, userId),
          isNull(userSessions.revokedAt),
          gt(userSessions.expiresAt, now),
        ),
      )
      .orderBy(desc(userSessions.lastActiveAt));

    return rows.map((row) => ({
      id: row.id,
      portal: row.portal as AuthPortal,
      deviceInfo: row.deviceInfo ?? null,
      ipAddress: row.ipAddress ?? null,
      lastActiveAt: row.lastActiveAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
      isCurrent: row.id === currentSessionId,
    }));
  }
}
