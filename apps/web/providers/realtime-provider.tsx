'use client';

import type {
  RealtimeEventEnvelope,
  ScenovixRealtimeEventType,
  UserNotificationDto,
} from '@scenovix/shared';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { io, type Socket } from 'socket.io-client';

import { publicEnv } from '@/lib/env';
import { useAuth } from '@/providers/auth-provider';

export type UnifiedRealtimeStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export type RealtimeSurface = 'customer' | 'pos' | 'scanner' | 'admin';

type EnvelopeListener = (envelope: RealtimeEventEnvelope) => void;

interface RealtimeContextValue {
  status: UnifiedRealtimeStatus;
  isConnected: boolean;
  lastEventAt: string | null;
  subscribeRooms: (rooms: string[]) => void;
  unsubscribeRooms: (rooms: string[]) => void;
  addListener: (eventType: string, listener: EnvelopeListener) => () => void;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  status: 'disconnected',
  isConnected: false,
  lastEventAt: null,
  subscribeRooms: () => {},
  unsubscribeRooms: () => {},
  addListener: () => () => {},
});

const MAX_SEEN_EVENT_IDS = 500;

function resolveWsOrigin(): string {
  try {
    return new URL(publicEnv.NEXT_PUBLIC_API_URL).origin;
  } catch {
    return publicEnv.NEXT_PUBLIC_API_URL.replace(/\/api\/v1\/?$/, '');
  }
}

function inferSurface(pathname: string | null): RealtimeSurface {
  if (!pathname) return 'customer';
  if (pathname.startsWith('/admin')) return 'admin';
  if (pathname.startsWith('/pos/scanner')) return 'scanner';
  if (pathname.startsWith('/pos')) return 'pos';
  return 'customer';
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { accessToken, isAuthenticated, user, clearSession } = useAuth();
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const surface = inferSurface(pathname);

  const [status, setStatus] = useState<UnifiedRealtimeStatus>('disconnected');
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const desiredRoomsRef = useRef<Map<string, number>>(new Map());
  const listenersRef = useRef<Map<string, Set<EnvelopeListener>>>(new Map());
  const seenEventIdsRef = useRef<string[]>([]);
  const seenEventSetRef = useRef<Set<string>>(new Set());
  const surfaceRef = useRef<RealtimeSurface>(surface);

  useEffect(() => {
    surfaceRef.current = surface;
    if (socketRef.current?.connected) {
      socketRef.current.emit('realtime.heartbeat', { surface });
    }
  }, [surface]);

  const markSeen = useCallback((eventId?: string): boolean => {
    if (!eventId) return false;
    if (seenEventSetRef.current.has(eventId)) {
      return true;
    }
    seenEventSetRef.current.add(eventId);
    seenEventIdsRef.current.push(eventId);
    if (seenEventIdsRef.current.length > MAX_SEEN_EVENT_IDS) {
      const evicted = seenEventIdsRef.current.shift();
      if (evicted) {
        seenEventSetRef.current.delete(evicted);
      }
    }
    return false;
  }, []);

  const routeEnvelopeToCaches = useCallback(
    (envelope: RealtimeEventEnvelope) => {
      const eventType = envelope.eventType as ScenovixRealtimeEventType | string;

      if (eventType === 'notification.created') {
        const notification = (envelope.payload as { notification?: UserNotificationDto })
          ?.notification;
        void queryClient.invalidateQueries({ queryKey: ['notifications'] });
        if (notification && !notification.isRead) {
          queryClient.setQueryData<{ unreadCount: number }>(
            ['notifications', 'unread-count'],
            (prev) => ({ unreadCount: (prev?.unreadCount ?? 0) + 1 }),
          );
        }
      } else if (eventType === 'notification.read' || eventType === 'notification.all_read') {
        void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      } else if (eventType.startsWith('booking.')) {
        void queryClient.invalidateQueries({ queryKey: ['customer', 'bookings'] });
        void queryClient.invalidateQueries({ queryKey: ['customer', 'booking-detail'] });
        void queryClient.invalidateQueries({ queryKey: ['customer', 'tickets'] });
        void queryClient.invalidateQueries({ queryKey: ['pos', 'bookings'] });
        void queryClient.invalidateQueries({ queryKey: ['pos', 'dashboard'] });
      } else if (eventType.startsWith('payment.')) {
        void queryClient.invalidateQueries({ queryKey: ['customer', 'booking-payment-status'] });
        void queryClient.invalidateQueries({ queryKey: ['customer', 'booking-detail'] });
        void queryClient.invalidateQueries({ queryKey: ['customer', 'bookings'] });
        void queryClient.invalidateQueries({ queryKey: ['customer', 'tickets'] });
        void queryClient.invalidateQueries({ queryKey: ['pos'] });
      } else if (eventType.startsWith('ticket.')) {
        void queryClient.invalidateQueries({ queryKey: ['customer', 'tickets'] });
        void queryClient.invalidateQueries({ queryKey: ['pos', 'tickets'] });
      } else if (eventType.startsWith('pos.')) {
        void queryClient.invalidateQueries({ queryKey: ['pos'] });
      } else if (eventType.startsWith('seat.')) {
        if (envelope.showtimeId) {
          void queryClient.invalidateQueries({
            queryKey: ['customer', 'showtime-seats', envelope.showtimeId],
          });
          void queryClient.invalidateQueries({
            queryKey: ['pos', 'showtimes', envelope.showtimeId, 'seats'],
          });
        }
      } else if (
        eventType.startsWith('showtime.') ||
        eventType.startsWith('branch.') ||
        eventType.startsWith('employee.') ||
        eventType.startsWith('movie.')
      ) {
        void queryClient.invalidateQueries({ queryKey: ['admin'] });
        void queryClient.invalidateQueries({ queryKey: ['catalogue'] });
        void queryClient.invalidateQueries({ queryKey: ['pos'] });
      }
    },
    [queryClient],
  );

  const dispatchEnvelope = useCallback(
    (envelope: RealtimeEventEnvelope) => {
      if (envelope.eventId && markSeen(envelope.eventId)) {
        return;
      }
      setLastEventAt(envelope.timestamp || new Date().toISOString());
      routeEnvelopeToCaches(envelope);

      const exactListeners = listenersRef.current.get(envelope.eventType);
      exactListeners?.forEach((fn) => fn(envelope));
      const wildcardListeners = listenersRef.current.get('*');
      wildcardListeners?.forEach((fn) => fn(envelope));
    },
    [markSeen, routeEnvelopeToCaches],
  );

  useEffect(() => {
    if (!isAuthenticated || !accessToken || !user) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      return;
    }

    const socket = io(`${resolveWsOrigin()}/realtime`, {
      auth: { token: accessToken },
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10_000,
    });

    socketRef.current = socket;
    const initTimer = window.setTimeout(() => {
      if (!socket.connected) {
        setStatus('connecting');
      }
    }, 0);

    const flushDesiredRooms = () => {
      const rooms = Array.from(desiredRoomsRef.current.entries())
        .filter(([, count]) => count > 0)
        .map(([room]) => room);
      if (rooms.length > 0) {
        socket.emit('realtime.subscribe', { rooms });
      }
    };

    socket.on('connect', () => {
      setStatus('connected');
      flushDesiredRooms();
      socket.emit('realtime.heartbeat', { surface: surfaceRef.current });
    });

    socket.io.on('reconnect_attempt', () => {
      setStatus('reconnecting');
    });

    socket.io.on('reconnect', () => {
      setStatus('connected');
      flushDesiredRooms();
      // Refresh active queries so missed gap events are reconciled cleanly
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    });

    socket.on('disconnect', () => {
      setStatus('disconnected');
    });

    socket.on('realtime.event', (envelope: RealtimeEventEnvelope) => {
      if (envelope && typeof envelope === 'object' && 'eventType' in envelope) {
        dispatchEnvelope(envelope);
      }
    });

    socket.on('session.revoked', () => {
      socket.disconnect();
      clearSession();
    });

    const heartbeatTimer = window.setInterval(() => {
      if (socket.connected) {
        socket.emit('realtime.heartbeat', { surface: surfaceRef.current });
      }
    }, 25_000);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(heartbeatTimer);
      socket.removeAllListeners();
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      setStatus('disconnected');
    };
  }, [accessToken, clearSession, dispatchEnvelope, isAuthenticated, queryClient, user]);

  const subscribeRooms = useCallback((rooms: string[]) => {
    const newRoomsToEmit: string[] = [];
    for (const room of rooms) {
      if (!room) continue;
      const current = desiredRoomsRef.current.get(room) ?? 0;
      desiredRoomsRef.current.set(room, current + 1);
      if (current === 0) {
        newRoomsToEmit.push(room);
      }
    }
    if (newRoomsToEmit.length > 0 && socketRef.current?.connected) {
      socketRef.current.emit('realtime.subscribe', { rooms: newRoomsToEmit });
    }
  }, []);

  const unsubscribeRooms = useCallback((rooms: string[]) => {
    const roomsToLeave: string[] = [];
    for (const room of rooms) {
      if (!room) continue;
      const current = desiredRoomsRef.current.get(room) ?? 0;
      if (current <= 1) {
        desiredRoomsRef.current.delete(room);
        roomsToLeave.push(room);
      } else {
        desiredRoomsRef.current.set(room, current - 1);
      }
    }
    if (roomsToLeave.length > 0 && socketRef.current?.connected) {
      socketRef.current.emit('realtime.unsubscribe', { rooms: roomsToLeave });
    }
  }, []);

  const addListener = useCallback((eventType: string, listener: EnvelopeListener) => {
    const set = listenersRef.current.get(eventType) ?? new Set<EnvelopeListener>();
    set.add(listener);
    listenersRef.current.set(eventType, set);
    return () => {
      set.delete(listener);
      if (set.size === 0) {
        listenersRef.current.delete(eventType);
      }
    };
  }, []);

  const value = useMemo<RealtimeContextValue>(
    () => ({
      status,
      isConnected: status === 'connected',
      lastEventAt,
      subscribeRooms,
      unsubscribeRooms,
      addListener,
    }),
    [addListener, lastEventAt, status, subscribeRooms, unsubscribeRooms],
  );

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtimeConnection() {
  return useContext(RealtimeContext);
}

export function useRealtimeEvent(
  eventType: ScenovixRealtimeEventType | '*',
  handler: EnvelopeListener,
) {
  const { addListener } = useRealtimeConnection();
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    return addListener(eventType, (envelope) => {
      handlerRef.current(envelope);
    });
  }, [addListener, eventType]);
}

export function useRealtimeRooms(rooms: string[], enabled = true) {
  const { subscribeRooms, unsubscribeRooms } = useRealtimeConnection();
  const key = rooms.filter(Boolean).sort().join('|');

  useEffect(() => {
    if (!enabled || !key) return;
    const targetRooms = key.split('|');
    subscribeRooms(targetRooms);
    return () => {
      unsubscribeRooms(targetRooms);
    };
  }, [enabled, key, subscribeRooms, unsubscribeRooms]);
}
