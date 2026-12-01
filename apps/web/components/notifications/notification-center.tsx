'use client';

import type { UserNotificationDto } from '@scenovix/shared';
import { Bell, CheckCheck, ExternalLink, Wifi, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  useMyNotifications,
  useNotificationMutations,
  useUnreadNotificationCount,
} from '@/hooks/use-notifications';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';
import { useRealtimeConnection } from '@/providers/realtime-provider';

function resolveNotificationHref(
  notification: UserNotificationDto,
  portal: 'customer' | 'pos' | 'admin',
): string | null {
  const payload = notification.payload ?? {};
  const bookingId =
    (typeof payload.bookingId === 'string' && payload.bookingId) ||
    (notification.relatedEntityType === 'BOOKING' ? notification.relatedEntityId : null);

  if (portal === 'customer') {
    if (bookingId) return `/account/bookings/${bookingId}`;
    if (notification.relatedEntityType === 'TICKET') return '/account/tickets';
    return '/account/notifications';
  }
  if (portal === 'pos') {
    if (bookingId) return '/pos/bookings';
    if (notification.relatedEntityType === 'CASHIER_SHIFT') return '/pos/shifts';
    return '/pos/dashboard';
  }
  if (portal === 'admin') {
    if (notification.relatedEntityType === 'BRANCH') return '/admin/branches';
    if (notification.relatedEntityType === 'SHOWTIME') return '/admin/showtimes';
    return '/admin/realtime';
  }
  return null;
}

export function NotificationCenter({
  portal = 'customer',
}: {
  portal?: 'customer' | 'pos' | 'admin';
}) {
  const { isAuthenticated } = useAuth();
  const { isConnected } = useRealtimeConnection();
  const [open, setOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const unreadQuery = useUnreadNotificationCount();
  const listQuery = useMyNotifications({
    page: 1,
    limit: 8,
    unreadOnly,
    enabled: open,
  });
  const { markRead, markAllRead } = useNotificationMutations();

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!isAuthenticated) {
    return null;
  }

  const unreadCount = unreadQuery.data?.unreadCount ?? 0;
  const items = listQuery.data?.items ?? [];

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        data-testid="notification-bell-button"
        className="relative h-9 w-9 p-0"
        onClick={() => setOpen((prev) => !prev)}
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span
            data-testid="notification-unread-badge"
            className="bg-primary text-primary-foreground absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </Button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notification center"
          data-testid="notification-popover"
          className="border-border bg-card text-card-foreground absolute right-0 z-50 mt-2 w-80 rounded-xl border shadow-xl sm:w-96"
        >
          <div className="border-border flex items-center justify-between border-b px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">Notifications</span>
              <Badge
                variant="outline"
                className={cn(
                  'gap-1 px-1.5 py-0 text-[10px]',
                  isConnected ? 'text-emerald-400' : 'text-zinc-400',
                )}
              >
                {isConnected ? (
                  <Wifi className="h-2.5 w-2.5" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />
                )}
                {isConnected ? 'Live' : 'Sync'}
              </Badge>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setUnreadOnly((prev) => !prev)}
              >
                {unreadOnly ? 'Show all' : 'Unread only'}
              </Button>
              {unreadCount > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={markAllRead.isPending}
                  onClick={() => markAllRead.mutate()}
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark all
                </Button>
              ) : null}
            </div>
          </div>

          <div className="max-h-96 divide-y overflow-y-auto">
            {listQuery.isLoading ? (
              <div className="text-muted-foreground p-6 text-center text-xs">
                Loading notifications...
              </div>
            ) : items.length === 0 ? (
              <div className="text-muted-foreground p-6 text-center text-xs">
                {unreadOnly ? 'No unread notifications.' : 'No notifications yet.'}
              </div>
            ) : (
              items.map((item) => {
                const href = resolveNotificationHref(item, portal);
                return (
                  <div
                    key={item.id}
                    data-testid={`notification-item-${item.id}`}
                    className={cn(
                      'flex flex-col gap-1.5 px-4 py-3 text-xs transition-colors',
                      !item.isRead ? 'bg-primary/5' : 'bg-transparent',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-foreground font-medium">{item.title}</p>
                      <Badge variant="outline" className="shrink-0 text-[9px]">
                        {item.category}
                      </Badge>
                    </div>
                    {item.message ? (
                      <p className="text-muted-foreground line-clamp-2">{item.message}</p>
                    ) : null}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-muted-foreground text-[10px]">
                        {new Date(item.createdAt).toLocaleString()}
                      </span>
                      <div className="flex items-center gap-2">
                        {!item.isRead ? (
                          <button
                            type="button"
                            className="text-primary text-[11px] font-medium hover:underline"
                            disabled={markRead.isPending}
                            onClick={() => markRead.mutate(item.id)}
                          >
                            Mark read
                          </button>
                        ) : null}
                        {href ? (
                          <Link
                            href={href}
                            onClick={() => {
                              if (!item.isRead) {
                                markRead.mutate(item.id);
                              }
                              setOpen(false);
                            }}
                            className="text-primary inline-flex items-center gap-0.5 text-[11px] font-medium hover:underline"
                          >
                            View
                            <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {portal === 'customer' ? (
            <div className="border-border border-t px-4 py-2.5 text-center">
              <Link
                href="/account/notifications"
                onClick={() => setOpen(false)}
                className="text-primary text-xs font-medium hover:underline"
              >
                Open full notification center
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
