import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { NotificationCategoryValue } from '@scenovix/shared';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { NotificationService } from './notification.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  async listMyNotifications(
    @CurrentUser() actor: AuthenticatedUserContext,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('unreadOnly') unreadOnly?: string,
    @Query('category') category?: NotificationCategoryValue,
  ) {
    const parsedPage = page ? Number(page) : undefined;
    const parsedLimit = limit ? Number(limit) : undefined;
    const data = await this.notificationService.listUserNotifications(actor.id, {
      page: parsedPage && Number.isFinite(parsedPage) ? parsedPage : undefined,
      limit: parsedLimit && Number.isFinite(parsedLimit) ? parsedLimit : undefined,
      unreadOnly: unreadOnly === 'true',
      category,
    });
    return {
      success: true,
      data,
    };
  }

  @Get('unread-count')
  async getUnreadCount(@CurrentUser() actor: AuthenticatedUserContext) {
    const data = await this.notificationService.getUnreadCount(actor.id);
    return {
      success: true,
      data,
    };
  }

  @HttpCode(HttpStatus.OK)
  @Patch(':notificationId/read')
  async markRead(
    @Param('notificationId', ParseUUIDPipe) notificationId: string,
    @CurrentUser() actor: AuthenticatedUserContext,
  ) {
    const data = await this.notificationService.markAsRead(actor.id, notificationId);
    return {
      success: true,
      data,
    };
  }

  @HttpCode(HttpStatus.OK)
  @Post('read-all')
  async markAllRead(@CurrentUser() actor: AuthenticatedUserContext) {
    const data = await this.notificationService.markAllAsRead(actor.id);
    return {
      success: true,
      data,
    };
  }
}
