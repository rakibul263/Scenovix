export type NotificationChannelValue = 'EMAIL' | 'SMS' | 'IN_APP' | 'PUSH';

export type NotificationCategoryValue =
  | 'BOOKING'
  | 'PAYMENT'
  | 'TICKET'
  | 'SHOWTIME'
  | 'MOVIE'
  | 'BRANCH_OPERATIONS'
  | 'EMPLOYEE_ADMIN'
  | 'SYSTEM_ALERT';

export type NotificationDeliveryStatusValue = 'PENDING' | 'DELIVERED' | 'FAILED' | 'SKIPPED';

export interface UserNotificationDto {
  id: string;
  userId: string;
  channel: NotificationChannelValue;
  category: NotificationCategoryValue;
  type: string;
  title: string;
  message: string | null;
  branchId: string | null;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  payload: Record<string, unknown>;
  isRead: boolean;
  readAt: string | null;
  sentAt: string | null;
  deliveryStatus: NotificationDeliveryStatusValue;
  createdAt: string;
}

export interface NotificationUnreadCountDto {
  unreadCount: number;
}
