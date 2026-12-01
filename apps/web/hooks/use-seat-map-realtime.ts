'use client';

import type {
  RealtimeEventEnvelope,
  RealtimeSeatUpdatePayloadDto,
  ShowtimeSeatMapResponseDto,
} from '@scenovix/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

import { publicEnv } from '@/lib/env';
import {
  type UnifiedRealtimeStatus,
  useRealtimeConnection,
  useRealtimeEvent,
  useRealtimeRooms,
} from '@/providers/realtime-provider';

export type SeatMapSocketStatus = UnifiedRealtimeStatus;

export function seatMapQueryKey(showtimeId: string) {
  return ['customer', 'showtime-seats', showtimeId] as const;
}

export function currentHoldQueryKey(showtimeId: string, userId?: string) {
  return ['customer', 'showtime-hold', showtimeId, userId ?? 'anon'] as const;
}

function resolveWsOrigin(): string {
  try {
    return new URL(publicEnv.NEXT_PUBLIC_API_URL).origin;
  } catch {
    return publicEnv.NEXT_PUBLIC_API_URL.replace(/\/api\/v1\/?$/, '');
  }
}

export function useSeatMapRealtime(params: {
  showtimeId?: string | null;
  accessToken?: string | null;
  initialInventoryVersion?: number;
  queryKey?: readonly unknown[];
  onReconcile?: () => void;
  onSeatUpdate?: (payload: RealtimeSeatUpdatePayloadDto) => void;
}) {
  const {
    showtimeId,
    accessToken,
    initialInventoryVersion = 0,
    queryKey,
    onReconcile,
    onSeatUpdate,
  } = params;

  const queryClient = useQueryClient();
  const unified = useRealtimeConnection();
  const [fallbackStatus, setFallbackStatus] = useState<SeatMapSocketStatus>('disconnected');
  const [fallbackLastEventAt, setFallbackLastEventAt] = useState<string | null>(null);

  const lastVersionRef = useRef<number>(initialInventoryVersion);
  const onReconcileRef = useRef(onReconcile);
  const onSeatUpdateRef = useRef(onSeatUpdate);
  const queryKeyRef = useRef(queryKey);

  useEffect(() => {
    if (initialInventoryVersion > lastVersionRef.current) {
      lastVersionRef.current = initialInventoryVersion;
    }
  }, [initialInventoryVersion]);

  useEffect(() => {
    onReconcileRef.current = onReconcile;
  }, [onReconcile]);

  useEffect(() => {
    onSeatUpdateRef.current = onSeatUpdate;
  }, [onSeatUpdate]);

  useEffect(() => {
    queryKeyRef.current = queryKey;
  }, [queryKey]);

  const applySeatUpdatePayload = useCallback(
    (payload: RealtimeSeatUpdatePayloadDto) => {
      if (!showtimeId || payload.showtimeId !== showtimeId) {
        return;
      }

      if (payload.eventVersion <= lastVersionRef.current) {
        return;
      }

      const expectedNext = lastVersionRef.current + 1;
      const hadGap = lastVersionRef.current > 0 && payload.eventVersion > expectedNext;
      lastVersionRef.current = payload.eventVersion;

      const targetKey = queryKeyRef.current ?? seatMapQueryKey(showtimeId);
      queryClient.setQueryData<ShowtimeSeatMapResponseDto>(targetKey, (existing) => {
        if (!existing) return existing;
        const patchMap = new Map(payload.seats.map((s) => [s.seatId, s]));

        let availableSeats = 0;
        let heldSeats = 0;
        let soldSeats = 0;
        let blockedSeats = 0;
        let unavailableSeats = 0;
        let totalSeats = 0;

        const nextSections = existing.sections.map((section) => ({
          ...section,
          rows: section.rows.map((row) => ({
            ...row,
            seats: row.seats.map((seat) => {
              const patch = patchMap.get(seat.seatId);
              const updatedSeat = patch
                ? {
                    ...seat,
                    state: patch.state,
                    holdExpiresAt: patch.expiresAt,
                    version: patch.seatVersion,
                  }
                : seat;

              totalSeats += 1;
              switch (updatedSeat.state) {
                case 'AVAILABLE':
                  availableSeats += 1;
                  break;
                case 'HELD':
                  heldSeats += 1;
                  break;
                case 'SOLD':
                  soldSeats += 1;
                  break;
                case 'BLOCKED':
                  blockedSeats += 1;
                  break;
                default:
                  unavailableSeats += 1;
                  break;
              }
              return updatedSeat;
            }),
          })),
        }));

        return {
          ...existing,
          showtime: {
            ...existing.showtime,
            inventoryVersion: Math.max(existing.showtime.inventoryVersion, payload.eventVersion),
          },
          summary: {
            totalSeats,
            availableSeats,
            heldSeats,
            soldSeats,
            blockedSeats,
            unavailableSeats,
          },
          sections: nextSections,
        };
      });

      onSeatUpdateRef.current?.(payload);

      if (hadGap) {
        onReconcileRef.current?.();
      }
    },
    [queryClient, showtimeId],
  );

  // Path A: Authenticated session -> share single unified `/realtime` Socket.IO connection
  const useUnifiedSocket = Boolean(showtimeId && accessToken);
  useRealtimeRooms(showtimeId ? [`showtime:${showtimeId}`] : [], useUnifiedSocket);

  const handleUnifiedSeatEnvelope = useCallback(
    (envelope: RealtimeEventEnvelope) => {
      if (!useUnifiedSocket || !showtimeId) return;
      if (!envelope.eventType.startsWith('seat.')) return;
      if (envelope.showtimeId && envelope.showtimeId !== showtimeId) return;

      const raw = envelope.payload as Partial<RealtimeSeatUpdatePayloadDto> | undefined;
      if (!raw || !Array.isArray(raw.seats)) {
        onReconcileRef.current?.();
        return;
      }

      applySeatUpdatePayload({
        eventType: (raw.eventType ??
          'seat.availability.updated') as RealtimeSeatUpdatePayloadDto['eventType'],
        showtimeId,
        eventVersion: raw.eventVersion ?? envelope.sequence ?? lastVersionRef.current + 1,
        occurredAt: raw.occurredAt ?? envelope.timestamp ?? new Date().toISOString(),
        seats: raw.seats,
      });
    },
    [applySeatUpdatePayload, showtimeId, useUnifiedSocket],
  );

  useRealtimeEvent('*', handleUnifiedSeatEnvelope);

  // Path B: Unauthenticated public showtime viewing -> dedicated read-only `/realtime/seats`
  useEffect(() => {
    if (!showtimeId || accessToken) {
      return;
    }

    const socket = io(`${resolveWsOrigin()}/realtime/seats`, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 8000,
    });

    const initTimer = window.setTimeout(() => {
      if (!socket.connected) {
        setFallbackStatus('connecting');
      }
    }, 0);

    socket.on('connect', () => {
      setFallbackStatus('connected');
      socket.emit('seat.subscribe', { showtimeId });
    });

    socket.io.on('reconnect_attempt', () => {
      setFallbackStatus('reconnecting');
    });

    socket.io.on('reconnect', () => {
      setFallbackStatus('connected');
      socket.emit('seat.subscribe', { showtimeId });
      onReconcileRef.current?.();
    });

    socket.on('disconnect', () => {
      setFallbackStatus('disconnected');
    });

    const handleLegacyPayload = (payload: RealtimeSeatUpdatePayloadDto) => {
      setFallbackLastEventAt(new Date().toISOString());
      applySeatUpdatePayload(payload);
    };

    socket.on('seat.held', handleLegacyPayload);
    socket.on('seat.released', handleLegacyPayload);
    socket.on('seat.hold.expired', handleLegacyPayload);
    socket.on('seat.sold', handleLegacyPayload);
    socket.on('seat.blocked', handleLegacyPayload);
    socket.on('seat.availability.updated', handleLegacyPayload);

    return () => {
      window.clearTimeout(initTimer);
      socket.emit('seat.unsubscribe', { showtimeId });
      socket.removeAllListeners();
      socket.disconnect();
      setFallbackStatus('disconnected');
    };
  }, [accessToken, applySeatUpdatePayload, showtimeId]);

  const effectiveFallbackStatus: SeatMapSocketStatus =
    showtimeId && !accessToken ? fallbackStatus : 'disconnected';

  return {
    status: useUnifiedSocket ? unified.status : effectiveFallbackStatus,
    isConnected: useUnifiedSocket ? unified.isConnected : effectiveFallbackStatus === 'connected',
    lastEventAt: useUnifiedSocket ? unified.lastEventAt : fallbackLastEventAt,
  };
}
