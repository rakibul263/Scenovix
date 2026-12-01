import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  and,
  branchEmployees,
  desc,
  eq,
  notifications,
  roles,
  sql,
  userRoles,
  users,
} from '@scenovix/database';
import {
  type NotificationCategoryValue,
  type NotificationChannelValue,
  type NotificationDeliveryStatusValue,
  type PaginatedResponse,
  RoleCode,
  type UserNotificationDto,
} from '@scenovix/shared';

import { DatabaseService } from '../../database/database.service';
import type { DbExecutor } from '../inventory/inventory-initialization.service';
import { RealtimeRoomBuilder } from '../realtime/realtime.constants';
import { RealtimeEventPublisher } from '../realtime/realtime-event-publisher.service';
import { NotificationDeliveryService } from './notification-delivery.service';

export interface DispatchUserNotificationInput {
  userId: string;
  branchId?: string | null;
  channel?: NotificationChannelValue;
  category: NotificationCategoryValue;
  type: string;
  title: string;
  message?: string | null;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  payload?: Record<string, unknown>;
  idempotencyKey?: string | null;
}

function mapNotificationRow(row: typeof notifications.$inferSelect): UserNotificationDto {
  return {
    id: row.id,
    userId: row.userId,
    channel: row.channel as NotificationChannelValue,
    category: row.category as NotificationCategoryValue,
    type: row.type,
    title: row.title ?? row.type,
    message: row.message ?? null,
    branchId: row.branchId ?? null,
    relatedEntityType: row.relatedEntityType ?? null,
    relatedEntityId: row.relatedEntityId ?? null,
    payload: row.payload ?? {},
    isRead: row.isRead,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    deliveryStatus: row.deliveryStatus as NotificationDeliveryStatusValue,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly deliveryService: NotificationDeliveryService,
    private readonly realtimePublisher: RealtimeEventPublisher,
  ) {}

  async dispatchNotification(
    input: DispatchUserNotificationInput,
    executor?: DbExecutor,
  ): Promise<UserNotificationDto | null> {
    if (!input.userId) {
      return null;
    }

    try {
      const db = executor ?? this.databaseService.getClient();
      const channel: NotificationChannelValue = input.channel ?? 'IN_APP';
      const delivery = await this.deliveryService.deliverViaChannel({
        channel,
        userId: input.userId,
        title: input.title,
        message: input.message ?? input.title,
      });

      const values = {
        userId: input.userId,
        branchId: input.branchId ?? null,
        channel,
        category: input.category,
        type: input.type,
        title: input.title.slice(0, 200),
        message: input.message ?? null,
        relatedEntityType: input.relatedEntityType ?? null,
        relatedEntityId: input.relatedEntityId ?? null,
        payload: input.payload ?? {},
        isRead: false,
        sentAt: delivery.status === 'DELIVERED' ? new Date() : null,
        deliveryStatus: delivery.status,
        deliveryAttempts: 1,
        lastError: delivery.status === 'FAILED' ? delivery.detail : null,
        idempotencyKey: input.idempotencyKey ?? null,
      };

      let insertedRow: typeof notifications.$inferSelect | undefined;
      if (input.idempotencyKey) {
        const res = await db
          .insert(notifications)
          .values(values)
          .onConflictDoNothing({
            target: notifications.idempotencyKey,
            where: sql`${notifications.idempotencyKey} IS NOT NULL`,
          })
          .returning();
        insertedRow = res[0];
      } else {
        const res = await db.insert(notifications).values(values).returning();
        insertedRow = res[0];
      }

      if (!insertedRow) {
        return null;
      }

      const dto = mapNotificationRow(insertedRow);

      // Push live notification envelope after persistence
      if (!executor) {
        this.realtimePublisher.publishImmediate({
          eventType: 'notification.created',
          aggregateType: 'NOTIFICATION',
          aggregateId: dto.id,
          branchId: dto.branchId,
          targetRooms: [
            RealtimeRoomBuilder.notification(dto.userId),
            RealtimeRoomBuilder.user(dto.userId),
          ],
          payload: { notification: dto },
        });
      }

      return dto;
    } catch (error) {
      this.logger.warn(
        `Notification dispatch skipped/failed (${input.type} -> ${input.userId}): ${
          error instanceof Error ? error.message : 'unknown'
        }`,
      );
      return null;
    }
  }

  async notifyActiveBranchStaff(params: {
    branchId: string;
    category: NotificationCategoryValue;
    type: string;
    title: string;
    message?: string | null;
    relatedEntityType?: string | null;
    relatedEntityId?: string | null;
    payload?: Record<string, unknown>;
    idempotencyPrefix?: string;
  }): Promise<void> {
    try {
      const db = this.databaseService.getClient();
      const staffRows = await db
        .select({ userId: branchEmployees.userId })
        .from(branchEmployees)
        .innerJoin(users, eq(users.id, branchEmployees.userId))
        .where(
          and(
            eq(branchEmployees.branchId, params.branchId),
            eq(branchEmployees.employeeStatus, 'ACTIVE'),
            eq(users.status, 'ACTIVE'),
          ),
        );

      const uniqueIds = Array.from(new Set(staffRows.map((s) => s.userId)));
      for (const userId of uniqueIds) {
        await this.dispatchNotification({
          userId,
          branchId: params.branchId,
          category: params.category,
          type: params.type,
          title: params.title,
          message: params.message,
          relatedEntityType: params.relatedEntityType,
          relatedEntityId: params.relatedEntityId,
          payload: params.payload,
          idempotencyKey: params.idempotencyPrefix ? `${params.idempotencyPrefix}:${userId}` : null,
        });
      }
    } catch (error) {
      this.logger.warn(
        `Branch staff notification broadcast failed: ${
          error instanceof Error ? error.message : 'unknown'
        }`,
      );
    }
  }

  async notifySuperAdmins(params: {
    branchId?: string | null;
    category: NotificationCategoryValue;
    type: string;
    title: string;
    message?: string | null;
    relatedEntityType?: string | null;
    relatedEntityId?: string | null;
    payload?: Record<string, unknown>;
    idempotencyPrefix?: string;
  }): Promise<void> {
    try {
      const db = this.databaseService.getClient();
      const adminRows = await db
        .select({ userId: userRoles.userId })
        .from(userRoles)
        .innerJoin(roles, eq(roles.id, userRoles.roleId))
        .innerJoin(users, eq(users.id, userRoles.userId))
        .where(and(eq(roles.code, RoleCode.SuperAdmin), eq(users.status, 'ACTIVE')));

      const uniqueIds = Array.from(new Set(adminRows.map((a) => a.userId)));
      for (const userId of uniqueIds) {
        await this.dispatchNotification({
          userId,
          branchId: params.branchId ?? null,
          category: params.category,
          type: params.type,
          title: params.title,
          message: params.message,
          relatedEntityType: params.relatedEntityType,
          relatedEntityId: params.relatedEntityId,
          payload: params.payload,
          idempotencyKey: params.idempotencyPrefix ? `${params.idempotencyPrefix}:${userId}` : null,
        });
      }
    } catch (error) {
      this.logger.warn(
        `Super Admin notification broadcast failed: ${
          error instanceof Error ? error.message : 'unknown'
        }`,
      );
    }
  }

  async listUserNotifications(
    userId: string,
    query: {
      page?: number;
      limit?: number;
      unreadOnly?: boolean;
      category?: NotificationCategoryValue;
    },
  ): Promise<PaginatedResponse<UserNotificationDto>> {
    const db = this.databaseService.getClient();
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50, Math.max(1, query.limit ?? 20));
    const offset = (page - 1) * limit;

    const conditions = [eq(notifications.userId, userId)];
    if (query.unreadOnly) {
      conditions.push(eq(notifications.isRead, false));
    }
    if (query.category) {
      conditions.push(eq(notifications.category, query.category));
    }

    const [countRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(...conditions));

    const rows = await db
      .select()
      .from(notifications)
      .where(and(...conditions))
      .orderBy(desc(notifications.createdAt))
      .limit(limit)
      .offset(offset);

    const totalItems = countRow?.count ?? 0;

    return {
      items: rows.map(mapNotificationRow),
      meta: {
        page,
        limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
    };
  }

  async getUnreadCount(userId: string): Promise<{ unreadCount: number }> {
    const db = this.databaseService.getClient();
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));

    return { unreadCount: row?.count ?? 0 };
  }

  async markAsRead(userId: string, notificationId: string): Promise<UserNotificationDto> {
    const db = this.databaseService.getClient();
    const [existing] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.id, notificationId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Notification not found.');
    }

    if (existing.userId !== userId) {
      throw new ForbiddenException('You are not authorized to access this notification.');
    }

    const [updated] = existing.isRead
      ? [existing]
      : await db
          .update(notifications)
          .set({ isRead: true, readAt: new Date() })
          .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
          .returning();

    const dto = mapNotificationRow(updated ?? existing);

    this.realtimePublisher.publishImmediate({
      eventType: 'notification.read',
      aggregateType: 'NOTIFICATION',
      aggregateId: dto.id,
      targetRooms: [RealtimeRoomBuilder.notification(userId), RealtimeRoomBuilder.user(userId)],
      payload: { notificationId: dto.id, readAt: dto.readAt },
    });

    return dto;
  }

  async markAllAsRead(userId: string): Promise<{ updatedCount: number }> {
    const db = this.databaseService.getClient();
    const updatedRows = await db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)))
      .returning({ id: notifications.id });

    if (updatedRows.length > 0) {
      this.realtimePublisher.publishImmediate({
        eventType: 'notification.all_read',
        aggregateType: 'NOTIFICATION',
        aggregateId: userId,
        targetRooms: [RealtimeRoomBuilder.notification(userId), RealtimeRoomBuilder.user(userId)],
        payload: { updatedCount: updatedRows.length },
      });
    }

    return { updatedCount: updatedRows.length };
  }
}
