'use client';

import { AlertTriangle, Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function SeatHoldCountdown({
  expiresAt,
  serverTimeOffsetMs = 0,
  totalDurationSeconds = 300,
  onExpired,
}: {
  expiresAt: string;
  serverTimeOffsetMs?: number;
  totalDurationSeconds?: number;
  onExpired: () => void;
}) {
  const expiresMs = new Date(expiresAt).getTime();
  const [nowServerMs, setNowServerMs] = useState(() => Date.now() + serverTimeOffsetMs);
  const firedExpiryRef = useRef<string | null>(null);

  const remainingSeconds = Math.max(0, Math.ceil((expiresMs - nowServerMs) / 1000));
  const isExpired = remainingSeconds <= 0;
  const isLowTime = !isExpired && remainingSeconds <= 60;
  const progressPct = Math.max(
    0,
    Math.min(100, (remainingSeconds / Math.max(60, totalDurationSeconds)) * 100),
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setNowServerMs(Date.now() + serverTimeOffsetMs);
    }, 1000);
    return () => clearInterval(timer);
  }, [serverTimeOffsetMs]);

  useEffect(() => {
    if (isExpired && firedExpiryRef.current !== expiresAt) {
      firedExpiryRef.current = expiresAt;
      onExpired();
    }
  }, [expiresAt, isExpired, onExpired]);

  if (isExpired) {
    return (
      <div
        role="alert"
        className="border-destructive/50 bg-destructive/15 text-destructive-foreground rounded-lg border p-3 text-xs"
      >
        <div className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="text-destructive h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Temporary Hold Expired</span>
        </div>
        <p className="mt-1 opacity-90">
          Your seat reservation timer ended. Refresh availability and select your seats again.
        </p>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-lg border p-3 ${
        isLowTime
          ? 'border-amber-500/50 bg-amber-950/35 text-amber-100'
          : 'border-emerald-500/40 bg-emerald-950/30 text-emerald-100'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-medium">
          <Clock
            className={`h-3.5 w-3.5 shrink-0 ${isLowTime ? 'text-amber-400' : 'text-emerald-400'}`}
            aria-hidden="true"
          />
          {isLowTime ? 'Expiring soon' : 'Seats temporarily held'}
        </span>
        <span className="font-mono text-base font-bold tabular-nums">
          {formatCountdown(remainingSeconds)}
        </span>
      </div>

      <div className="bg-background/50 mt-2 h-1.5 w-full overflow-hidden rounded-full">
        <div
          className={`h-full transition-all duration-500 ${
            isLowTime ? 'bg-amber-400' : 'bg-emerald-400'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
}
