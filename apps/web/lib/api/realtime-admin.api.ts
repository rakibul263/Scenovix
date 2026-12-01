import type {
  RealtimeObservabilitySnapshotDto,
  RealtimeOutboxEventDto,
  RealtimeOutboxStatusValue,
} from '@scenovix/shared';

import { apiRequest } from '@/lib/api-client';

export async function getRealtimeHealthSnapshot(
  accessToken?: string | null,
  signal?: AbortSignal,
): Promise<RealtimeObservabilitySnapshotDto> {
  return apiRequest<RealtimeObservabilitySnapshotDto>('/admin/realtime/health', {
    accessToken,
    signal,
  });
}

export async function listRealtimeOutboxEvents(
  params: {
    status?: RealtimeOutboxStatusValue;
    limit?: number;
  } = {},
  accessToken?: string | null,
  signal?: AbortSignal,
): Promise<RealtimeOutboxEventDto[]> {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.limit) qs.set('limit', String(params.limit));
  const queryStr = qs.toString();
  return apiRequest<RealtimeOutboxEventDto[]>(
    `/admin/realtime/outbox${queryStr ? `?${queryStr}` : ''}`,
    {
      accessToken,
      signal,
    },
  );
}

export async function retryRealtimeOutboxEvent(
  eventId: string,
  accessToken?: string | null,
): Promise<{ requeued: boolean; eventId: string }> {
  return apiRequest<{ requeued: boolean; eventId: string }>(
    `/admin/realtime/outbox/${eventId}/retry`,
    {
      method: 'POST',
      accessToken,
    },
  );
}
