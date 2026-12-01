export const REALTIME_NAMESPACES = {
  UNIFIED: '/realtime',
  LEGACY_SEATS: '/realtime/seats',
  LEGACY_POS: '/realtime/pos',
} as const;

export const RealtimeRoomBuilder = {
  user: (userId: string) => `user:${userId}`,
  notification: (userId: string) => `notification:${userId}`,
  booking: (bookingId: string) => `booking:${bookingId}`,
  branch: (branchId: string) => `branch:${branchId}`,
  showtime: (showtimeId: string) => `showtime:${showtimeId}`,
  adminGlobal: () => 'admin:global',
} as const;

export function getAllowedWsCorsOrigins(): string[] {
  const raw = process.env.CORS_ORIGIN?.trim() || 'http://localhost:3000';
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0 && entry !== '*');
}

export function isWsOriginAllowed(origin: string | undefined): boolean {
  if (!origin) {
    // Allow non-browser Socket.IO clients (e.g., Node/integration clients) cleanly
    return true;
  }
  const allowed = getAllowedWsCorsOrigins();
  if (allowed.length === 0) {
    return false;
  }
  return allowed.includes(origin);
}

export const WORKSPACE_WS_CORS = {
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    if (isWsOriginAllowed(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error('WebSocket origin rejected by CORS policy.'), false);
  },
  credentials: true,
};
