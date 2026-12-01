import type { TicketScanResultCode } from '@scenovix/shared';

export interface EntryWindowEvaluation {
  windowOpenAt: Date;
  windowCloseAt: Date;
  eligible: boolean;
  resultCode: Extract<TicketScanResultCode, 'VALID' | 'NOT_YET_VALID' | 'SHOWTIME_CLOSED'>;
  reason: string | null;
}

export function computeEntryWindowBounds(params: {
  showtimeStart: Date;
  showtimeEnd: Date;
  entryOpenMinutesBefore: number;
  entryCloseMinutesAfterStart: number | null;
}): { windowOpenAt: Date; windowCloseAt: Date } {
  const openBeforeMs = Math.max(0, params.entryOpenMinutesBefore) * 60_000;
  const windowOpenAt = new Date(params.showtimeStart.getTime() - openBeforeMs);
  const windowCloseAt =
    params.entryCloseMinutesAfterStart !== null && params.entryCloseMinutesAfterStart !== undefined
      ? new Date(
          params.showtimeStart.getTime() + Math.max(0, params.entryCloseMinutesAfterStart) * 60_000,
        )
      : new Date(params.showtimeEnd.getTime());

  return { windowOpenAt, windowCloseAt };
}

export function evaluateShowtimeEntryWindow(params: {
  now: Date;
  showtimeStart: Date;
  showtimeEnd: Date;
  entryOpenMinutesBefore: number;
  entryCloseMinutesAfterStart: number | null;
}): EntryWindowEvaluation {
  const { windowOpenAt, windowCloseAt } = computeEntryWindowBounds(params);

  if (params.now.getTime() < windowOpenAt.getTime()) {
    return {
      windowOpenAt,
      windowCloseAt,
      eligible: false,
      resultCode: 'NOT_YET_VALID',
      reason: `Entry doors open ${params.entryOpenMinutesBefore} minutes before showtime start.`,
    };
  }

  if (params.now.getTime() > windowCloseAt.getTime()) {
    return {
      windowOpenAt,
      windowCloseAt,
      eligible: false,
      resultCode: 'SHOWTIME_CLOSED',
      reason: 'Entry window for this showtime has closed.',
    };
  }

  return {
    windowOpenAt,
    windowCloseAt,
    eligible: true,
    resultCode: 'VALID',
    reason: null,
  };
}
