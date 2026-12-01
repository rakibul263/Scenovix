'use client';

import type { NotificationCategoryValue } from '@scenovix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  getUnreadNotificationCount,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/lib/api/notifications.api';
import { useAuth } from '@/providers/auth-provider';

export function useMyNotifications(params?: {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
  category?: NotificationCategoryValue;
  enabled?: boolean;
}) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: [
      'notifications',
      'list',
      params?.page ?? 1,
      params?.limit ?? 15,
      params?.unreadOnly ?? false,
      params?.category ?? 'ALL',
    ],
    enabled: Boolean(isAuthenticated && accessToken && (params?.enabled ?? true)),
    queryFn: ({ signal }) =>
      listMyNotifications({
        page: params?.page ?? 1,
        limit: params?.limit ?? 15,
        unreadOnly: params?.unreadOnly,
        category: params?.category,
        accessToken,
        signal,
      }),
    refetchInterval: 45_000,
  });
}

export function useUnreadNotificationCount() {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['notifications', 'unread-count'],
    enabled: Boolean(isAuthenticated && accessToken),
    queryFn: ({ signal }) => getUnreadNotificationCount(accessToken, signal),
    refetchInterval: 30_000,
  });
}

export function useNotificationMutations() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const markRead = useMutation({
    mutationFn: (notificationId: string) => markNotificationRead(notificationId, accessToken),
    onSuccess: invalidate,
  });

  const markAllRead = useMutation({
    mutationFn: () => markAllNotificationsRead(accessToken),
    onSuccess: invalidate,
  });

  return { markRead, markAllRead };
}
