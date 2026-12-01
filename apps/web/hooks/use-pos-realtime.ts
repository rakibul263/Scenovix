'use client';

import type { RealtimeEventEnvelope } from '@scenovix/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';

import {
  type UnifiedRealtimeStatus,
  useRealtimeConnection,
  useRealtimeEvent,
  useRealtimeRooms,
} from '@/providers/realtime-provider';

export type PosSocketStatus = UnifiedRealtimeStatus;

export function usePosRealtime(params: {
  branchId?: string | null;
  accessToken?: string | null;
  onBranchEvent?: (envelope: RealtimeEventEnvelope) => void;
}) {
  const { branchId, accessToken, onBranchEvent } = params;
  const queryClient = useQueryClient();
  const { status, isConnected, lastEventAt } = useRealtimeConnection();
  const callbackRef = useRef(onBranchEvent);

  useEffect(() => {
    callbackRef.current = onBranchEvent;
  }, [onBranchEvent]);

  const rooms = branchId ? [`branch:${branchId}`] : [];
  useRealtimeRooms(rooms, Boolean(branchId && accessToken));

  const handleEvent = useCallback(
    (envelope: RealtimeEventEnvelope) => {
      if (branchId && envelope.branchId && envelope.branchId !== branchId) {
        return;
      }
      if (
        envelope.eventType.startsWith('pos.') ||
        envelope.eventType.startsWith('booking.') ||
        envelope.eventType.startsWith('payment.') ||
        envelope.eventType.startsWith('ticket.') ||
        envelope.eventType.startsWith('showtime.')
      ) {
        void queryClient.invalidateQueries({ queryKey: ['pos', 'dashboard'] });
        void queryClient.invalidateQueries({ queryKey: ['pos', 'sales'] });
        void queryClient.invalidateQueries({ queryKey: ['pos', 'bookings'] });
        void queryClient.invalidateQueries({ queryKey: ['pos', 'shifts'] });
        void queryClient.invalidateQueries({ queryKey: ['pos', 'active-shift'] });
        void queryClient.invalidateQueries({ queryKey: ['pos', 'showtimes'] });
        callbackRef.current?.(envelope);
      }
    },
    [branchId, queryClient],
  );

  useRealtimeEvent('*', handleEvent);

  return {
    status,
    isConnected,
    lastEventAt,
  };
}
