'use client';

import type { NotificationCategoryValue } from '@scenovix/shared';
import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { CustomerAccountShell } from '@/components/customer/customer-account-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  useMyNotifications,
  useNotificationMutations,
  useUnreadNotificationCount,
} from '@/hooks/use-notifications';
import { cn } from '@/lib/utils';

const CATEGORIES: Array<{ value: NotificationCategoryValue | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'BOOKING', label: 'Bookings' },
  { value: 'PAYMENT', label: 'Payments' },
  { value: 'TICKET', label: 'Tickets' },
  { value: 'SHOWTIME', label: 'Showtimes' },
  { value: 'SYSTEM_ALERT', label: 'Alerts' },
];

export default function CustomerNotificationsPage() {
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [category, setCategory] = useState<NotificationCategoryValue | 'ALL'>('ALL');

  const unreadQuery = useUnreadNotificationCount();
  const notificationsQuery = useMyNotifications({
    page,
    limit: 15,
    unreadOnly,
    category: category === 'ALL' ? undefined : category,
  });
  const { markRead, markAllRead } = useNotificationMutations();

  const items = notificationsQuery.data?.items ?? [];
  const meta = notificationsQuery.data?.meta;
  const unreadCount = unreadQuery.data?.unreadCount ?? 0;

  return (
    <CustomerAccountShell
      title="Notification Center"
      description="Track booking confirmations, digital ticket updates, refunds, and schedule changes in real time."
    >
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="text-primary h-4 w-4" aria-hidden="true" />
              Inbox
              {unreadCount > 0 ? (
                <Badge variant="default" className="text-[11px]">
                  {unreadCount} unread
                </Badge>
              ) : null}
            </CardTitle>
            <CardDescription>
              Real-time synchronized alerts for your Scenovix account
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={unreadOnly ? 'default' : 'outline'}
              size="sm"
              onClick={() => {
                setUnreadOnly((prev) => !prev);
                setPage(1);
              }}
            >
              {unreadOnly ? 'Unread Only' : 'Show All'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={unreadCount === 0 || markAllRead.isPending}
              onClick={() => markAllRead.mutate()}
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark All Read
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((item) => (
              <Button
                key={item.value}
                type="button"
                size="xs"
                variant={category === item.value ? 'default' : 'outline'}
                onClick={() => {
                  setCategory(item.value);
                  setPage(1);
                }}
              >
                {item.label}
              </Button>
            ))}
          </div>

          {notificationsQuery.isLoading ? (
            <div className="text-muted-foreground py-8 text-center text-sm">
              Loading notifications...
            </div>
          ) : items.length === 0 ? (
            <div className="border-border text-muted-foreground rounded-lg border border-dashed py-10 text-center text-sm">
              No notifications match your current filter.
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const payload = item.payload ?? {};
                const bookingId =
                  (typeof payload.bookingId === 'string' && payload.bookingId) ||
                  (item.relatedEntityType === 'BOOKING' ? item.relatedEntityId : null);
                const href = bookingId
                  ? `/account/bookings/${bookingId}`
                  : item.relatedEntityType === 'TICKET'
                    ? '/account/tickets'
                    : null;

                return (
                  <div
                    key={item.id}
                    className={cn(
                      'border-border flex flex-col gap-2 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between',
                      !item.isRead ? 'border-primary/40 bg-primary/5' : 'bg-card/40',
                    )}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{item.title}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {item.category}
                        </Badge>
                        {!item.isRead ? (
                          <Badge variant="default" className="text-[10px]">
                            Unread
                          </Badge>
                        ) : null}
                      </div>
                      {item.message ? (
                        <p className="text-muted-foreground text-xs">{item.message}</p>
                      ) : null}
                      <p className="text-muted-foreground text-[11px]">
                        {new Date(item.createdAt).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {!item.isRead ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          disabled={markRead.isPending}
                          onClick={() => markRead.mutate(item.id)}
                        >
                          Mark Read
                        </Button>
                      ) : null}
                      {href ? (
                        <Button type="button" variant="outline" size="xs" asChild>
                          <Link href={href}>
                            Details
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between pt-2 text-xs">
              <span className="text-muted-foreground">
                Page {meta.page} of {meta.totalPages} ({meta.totalItems} total)
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </CustomerAccountShell>
  );
}
