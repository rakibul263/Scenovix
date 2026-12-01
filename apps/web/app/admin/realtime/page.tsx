'use client';

import type { RealtimeOutboxStatusValue } from '@scenovix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, RefreshCw, RotateCcw, Server, Users } from 'lucide-react';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  getRealtimeHealthSnapshot,
  listRealtimeOutboxEvents,
  retryRealtimeOutboxEvent,
} from '@/lib/api/realtime-admin.api';
import { useAuth } from '@/providers/auth-provider';
import { useRealtimeConnection } from '@/providers/realtime-provider';

const OUTBOX_STATUS_FILTERS: Array<RealtimeOutboxStatusValue | 'ALL'> = [
  'ALL',
  'PENDING',
  'FAILED',
  'DEAD_LETTER',
  'DELIVERED',
];

export default function AdminRealtimeObservabilityPage() {
  const { accessToken, isAuthenticated } = useAuth();
  const { status: wsStatus } = useRealtimeConnection();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<RealtimeOutboxStatusValue | 'ALL'>('ALL');

  const healthQuery = useQuery({
    queryKey: ['admin', 'realtime', 'health'],
    enabled: isAuthenticated && Boolean(accessToken),
    queryFn: ({ signal }) => getRealtimeHealthSnapshot(accessToken, signal),
    refetchInterval: 15_000,
  });

  const outboxQuery = useQuery({
    queryKey: ['admin', 'realtime', 'outbox', statusFilter],
    enabled: isAuthenticated && Boolean(accessToken),
    queryFn: ({ signal }) =>
      listRealtimeOutboxEvents(
        {
          status: statusFilter === 'ALL' ? undefined : statusFilter,
          limit: 50,
        },
        accessToken,
        signal,
      ),
    refetchInterval: 15_000,
  });

  const retryMutation = useMutation({
    mutationFn: (eventId: string) => retryRealtimeOutboxEvent(eventId, accessToken),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'realtime'] });
    },
  });

  const health = healthQuery.data;
  const outboxItems = outboxQuery.data ?? [];

  return (
    <AdminShell
      title="Realtime & Event Outbox"
      subtitle="Live Socket.IO connectivity, presence counters, Redis adapter mode, and durable outbox delivery."
      actions={
        <div className="flex items-center gap-2">
          <Badge variant="outline">Client WS: {wsStatus}</Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void healthQuery.refetch();
              void outboxQuery.refetch();
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                Active Sockets
              </CardDescription>
              <CardTitle className="text-2xl">
                {health ? health.connections.totalActive : '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs">
              Customer: {health?.connections.customerSockets ?? 0} · Staff:{' '}
              {health?.connections.employeeSockets ?? 0} · Admin:{' '}
              {health?.connections.adminSockets ?? 0}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                Unique Users Online
              </CardDescription>
              <CardTitle className="text-2xl">
                {health ? health.presence.uniqueUsersOnline : '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs">
              Scanners: {health?.presence.activeScannerSockets ?? 0} · Reconnects:{' '}
              {health?.connections.totalReconnections ?? 0}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Outbox Queue</CardDescription>
              <CardTitle className="text-2xl">
                {health ? health.outbox.pendingCount + health.outbox.failedCount : '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs">
              Delivered: {health?.outbox.deliveredCount ?? 0} · Dead letter:{' '}
              {health?.outbox.deadLetterCount ?? 0}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <Server className="h-3.5 w-3.5" aria-hidden="true" />
                Adapter Mode
              </CardDescription>
              <CardTitle className="text-lg">{health?.redis.mode ?? '—'}</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-xs">
              Redis: {health?.redis.status ?? '—'} · Email:{' '}
              {health?.notifications.emailTransportConfigured ? 'SMTP Ready' : 'Not Configured'}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Transactional Event Outbox</CardTitle>
              <CardDescription>
                Inspect durable PostgreSQL outbox deliveries, retries, and dead-lettered events.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {OUTBOX_STATUS_FILTERS.map((status) => (
                <Button
                  key={status}
                  type="button"
                  size="xs"
                  variant={statusFilter === status ? 'default' : 'outline'}
                  onClick={() => setStatusFilter(status)}
                >
                  {status}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {outboxQuery.isLoading ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                Loading outbox events...
              </p>
            ) : outboxItems.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                No outbox events match the selected filter.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-border text-muted-foreground border-b">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Event</th>
                      <th className="py-2 pr-3 font-medium">Aggregate</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium">Attempts</th>
                      <th className="py-2 pr-3 font-medium">Timestamp</th>
                      <th className="py-2 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-border divide-y">
                    {outboxItems.map((evt) => (
                      <tr key={evt.id}>
                        <td className="py-2.5 pr-3 font-mono font-medium">{evt.eventType}</td>
                        <td className="text-muted-foreground py-2.5 pr-3 font-mono">
                          {evt.aggregateType}:{evt.aggregateId.slice(0, 8)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge
                            variant={evt.status === 'DEAD_LETTER' ? 'destructive' : 'outline'}
                            className="text-[10px]"
                          >
                            {evt.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-3">
                          {evt.attempts}/{evt.maxAttempts}
                        </td>
                        <td className="text-muted-foreground py-2.5 pr-3">
                          {new Date(evt.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 text-right">
                          {evt.status === 'FAILED' || evt.status === 'DEAD_LETTER' ? (
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              disabled={retryMutation.isPending}
                              onClick={() => retryMutation.mutate(evt.id)}
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              Retry
                            </Button>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
