import {
  ANALYTICS_DATE_PRESETS,
  type AnalyticsDatePreset,
  type AnalyticsGranularity,
  branchLocalToUtcDate,
  formatMinorUnitsToDecimal,
  isValidIanaTimeZone,
  utcToBranchLocalParts,
} from '@scenovix/shared';

export interface ResolvedAnalyticsWindow {
  fromDate: string;
  toDate: string;
  previousFromDate: string;
  previousToDate: string;
  startUtc: Date;
  endExclusiveUtc: Date;
  previousStartUtc: Date;
  previousEndExclusiveUtc: Date;
  timezone: string;
  dayCount: number;
}

function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const [yStr = '1970', mStr = '1', dStr = '1'] = isoDate.split('-');
  const utcDate = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr) + deltaDays));
  const y = utcDate.getUTCFullYear();
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function countInclusiveDays(fromDate: string, toDate: string): number {
  const start = Date.parse(`${fromDate}T00:00:00.000Z`);
  const end = Date.parse(`${toDate}T00:00:00.000Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
    return 1;
  }
  return Math.floor((end - start) / 86_400_000) + 1;
}

export function resolveAnalyticsDateWindow(params: {
  preset?: AnalyticsDatePreset;
  fromDate?: string;
  toDate?: string;
  timezone?: string;
  now?: Date;
}): ResolvedAnalyticsWindow {
  const tz = params.timezone && isValidIanaTimeZone(params.timezone) ? params.timezone : 'UTC';
  const now = params.now ?? new Date();
  const todayLocal = utcToBranchLocalParts(now, tz).localDate;

  let fromDate: string;
  let toDate: string;

  if (params.fromDate || params.toDate) {
    fromDate = params.fromDate ?? params.toDate ?? todayLocal;
    toDate = params.toDate ?? params.fromDate ?? todayLocal;
  } else {
    const preset: AnalyticsDatePreset =
      params.preset && ANALYTICS_DATE_PRESETS.includes(params.preset) ? params.preset : '7d';
    switch (preset) {
      case 'today':
        fromDate = todayLocal;
        toDate = todayLocal;
        break;
      case '30d':
        fromDate = addDaysToIsoDate(todayLocal, -29);
        toDate = todayLocal;
        break;
      case 'this_month': {
        const [y, m] = todayLocal.split('-');
        fromDate = `${y}-${m}-01`;
        toDate = todayLocal;
        break;
      }
      case '7d':
      default:
        fromDate = addDaysToIsoDate(todayLocal, -6);
        toDate = todayLocal;
        break;
    }
  }

  if (fromDate > toDate) {
    const swap = fromDate;
    fromDate = toDate;
    toDate = swap;
  }

  const dayCount = countInclusiveDays(fromDate, toDate);
  const previousToDate = addDaysToIsoDate(fromDate, -1);
  const previousFromDate = addDaysToIsoDate(previousToDate, -(dayCount - 1));

  const startUtc = branchLocalToUtcDate(fromDate, '00:00', tz);
  const endExclusiveUtc = branchLocalToUtcDate(addDaysToIsoDate(toDate, 1), '00:00', tz);
  const previousStartUtc = branchLocalToUtcDate(previousFromDate, '00:00', tz);
  const previousEndExclusiveUtc = startUtc;

  return {
    fromDate,
    toDate,
    previousFromDate,
    previousToDate,
    startUtc,
    endExclusiveUtc,
    previousStartUtc,
    previousEndExclusiveUtc,
    timezone: tz,
    dayCount,
  };
}

/**
 * Formats (numerator / denominator) * 100 to exact 2-decimal percentage string, returning '0.00' on zero denominator.
 */
export function safePercentage(numerator: number, denominator: number): string {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return '0.00';
  }
  const scaled = Math.round((numerator / denominator) * 10_000);
  const whole = Math.trunc(scaled / 100);
  const frac = Math.abs(scaled % 100)
    .toString()
    .padStart(2, '0');
  return `${scaled < 0 && whole === 0 ? '-' : ''}${whole}.${frac}`;
}

/**
 * BigInt minor-unit percentage (e.g. share or occupancy) rounded half-up to 2 decimal places.
 */
export function minorUnitPercentage(numeratorMinor: bigint, denominatorMinor: bigint): string {
  if (denominatorMinor <= 0n || numeratorMinor <= 0n) {
    return '0.00';
  }
  const basisPoints = (numeratorMinor * 10_000n + denominatorMinor / 2n) / denominatorMinor;
  return formatMinorUnitsToDecimal(basisPoints);
}

/**
 * Signed percentage growth comparing current vs previous period minor units; returns null when previous <= 0n.
 */
export function computeGrowthPercentageMinor(
  currentMinor: bigint,
  previousMinor: bigint,
): string | null {
  if (previousMinor <= 0n) {
    return null;
  }
  const diff = currentMinor - previousMinor;
  const absDiff = diff < 0n ? -diff : diff;
  const pctUnits = (absDiff * 10_000n + previousMinor / 2n) / previousMinor;
  const formatted = formatMinorUnitsToDecimal(pctUnits);
  return diff < 0n && pctUnits > 0n ? `-${formatted}` : formatted;
}

export function computeGrowthCountPct(currentCount: number, previousCount: number): string | null {
  if (!Number.isFinite(previousCount) || previousCount <= 0) {
    return null;
  }
  const diff = currentCount - previousCount;
  const pct = (diff / previousCount) * 100;
  return pct.toFixed(2);
}

export function getBucketDateKey(
  timestamp: Date | string,
  timeZone: string,
  granularity: AnalyticsGranularity,
): string {
  const parts = utcToBranchLocalParts(timestamp, timeZone);
  if (granularity === 'month') {
    return `${parts.year}-${String(parts.month).padStart(2, '0')}`;
  }
  if (granularity === 'week') {
    const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
    const dayOfWeek = d.getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    return addDaysToIsoDate(parts.localDate, mondayOffset);
  }
  return parts.localDate;
}
