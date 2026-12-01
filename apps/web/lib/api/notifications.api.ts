import type {
  NotificationCategoryValue,
  NotificationUnreadCountDto,
  PaginatedResponse,
  UserNotificationDto,
} from '@scenovix/shared';

import { apiRequest } from '@/lib/api-client';

export interface ListNotificationsParams {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
  category?: NotificationCategoryValue;
  accessToken?: string | null;
  signal?: AbortSignal;
}

export async function listMyNotifications(
  params: ListNotificationsParams = {},
): Promise<PaginatedResponse<UserNotificationDto>> {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.unreadOnly) qs.set('unreadOnly', 'true');
  if (params.category) qs.set('category', params.category);

  const queryStr = qs.toString();
  return apiRequest<PaginatedResponse<UserNotificationDto>>(
    `/notifications${queryStr ? `?${queryStr}` : ''}`,
    {
      accessToken: params.accessToken,
      signal: params.signal,
    },
  );
}

export async function getUnreadNotificationCount(
  accessToken?: string | null,
  signal?: AbortSignal,
): Promise<NotificationUnreadCountDto> {
  return apiRequest<NotificationUnreadCountDto>('/notifications/unread-count', {
    accessToken,
    signal,
  });
}

export async function markNotificationRead(
  notificationId: string,
  accessToken?: string | null,
): Promise<UserNotificationDto> {
  return apiRequest<UserNotificationDto>(`/notifications/${notificationId}/read`, {
    method: 'PATCH',
    accessToken,
  });
}

export async function markAllNotificationsRead(
  accessToken?: string | null,
): Promise<{ markedCount: number }> {
  return apiRequest<{ markedCount: number }>('/notifications/read-all', {
    method: 'POST',
    accessToken,
  });
}
