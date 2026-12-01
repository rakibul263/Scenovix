import { buildCsvDocument, parseDecimalToMinorUnits, sanitizeCsvCell } from '@scenovix/shared';

import {
  computeGrowthCountPct,
  computeGrowthPercentageMinor,
  getBucketDateKey,
  minorUnitPercentage,
  resolveAnalyticsDateWindow,
  safePercentage,
} from './analytics-math.utils';

describe('Phase 14 Analytics Financial Math, Timezone & Export Security', () => {
  it('computes safe percentages without NaN or division-by-zero errors', () => {
    expect(safePercentage(0, 0)).toBe('0.00');
    expect(safePercentage(10, 0)).toBe('0.00');
    expect(safePercentage(1, 3)).toBe('33.33');
    expect(safePercentage(2, 3)).toBe('66.67');
    expect(minorUnitPercentage(2500n, 10000n)).toBe('25.00');
    expect(minorUnitPercentage(100n, 0n)).toBe('0.00');
  });

  it('computes signed minor-unit growth and count deltas accurately without float drift', () => {
    const rev1 = parseDecimalToMinorUnits('1250.50');
    const prev1 = parseDecimalToMinorUnits('1000.40');
    expect(computeGrowthPercentageMinor(rev1, prev1)).toBe('25.00');
    expect(computeGrowthPercentageMinor(parseDecimalToMinorUnits('750.00'), 100000n)).toBe(
      '-25.00',
    );
    expect(computeGrowthPercentageMinor(5000n, 0n)).toBeNull();

    expect(computeGrowthCountPct(120, 100)).toBe('20.00');
    expect(computeGrowthCountPct(50, 0)).toBeNull();
  });

  it('translates local calendar dates cleanly into exact timezone UTC bounds and comparison windows', () => {
    const windowDhaka = resolveAnalyticsDateWindow({
      fromDate: '2026-05-10',
      toDate: '2026-05-12',
      timezone: 'Asia/Dhaka', // UTC+6 year-round
    });

    expect(windowDhaka.fromDate).toBe('2026-05-10');
    expect(windowDhaka.toDate).toBe('2026-05-12');
    expect(windowDhaka.dayCount).toBe(3);
    expect(windowDhaka.previousFromDate).toBe('2026-05-07');
    expect(windowDhaka.previousToDate).toBe('2026-05-09');
    expect(windowDhaka.startUtc.toISOString()).toBe('2026-05-09T18:00:00.000Z');
    expect(windowDhaka.endExclusiveUtc.toISOString()).toBe('2026-05-12T18:00:00.000Z');
    expect(windowDhaka.previousStartUtc.toISOString()).toBe('2026-05-06T18:00:00.000Z');
    expect(windowDhaka.previousEndExclusiveUtc.toISOString()).toBe(
      windowDhaka.startUtc.toISOString(),
    );

    // Preset windows honor branch timezone day rollover
    const todayWindow = resolveAnalyticsDateWindow({
      preset: 'today',
      timezone: 'Asia/Dhaka',
      now: new Date('2026-05-10T20:00:00.000Z'), // 02:00 AM May 11 in Asia/Dhaka
    });
    expect(todayWindow.fromDate).toBe('2026-05-11');
    expect(todayWindow.toDate).toBe('2026-05-11');
  });

  it('buckets UTC timestamps into branch-local day, Monday-start week, and month keys', () => {
    const ts = new Date('2026-05-10T20:30:00.000Z'); // 2026-05-11 02:30 (Mon) in Asia/Dhaka
    expect(getBucketDateKey(ts, 'Asia/Dhaka', 'day')).toBe('2026-05-11');
    expect(getBucketDateKey(ts, 'Asia/Dhaka', 'week')).toBe('2026-05-11');
    expect(getBucketDateKey(ts, 'Asia/Dhaka', 'month')).toBe('2026-05');
  });

  it('neutralizes spreadsheet formula injection in CSV export cells and documents', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvCell('+123')).toBe("'+123");
    expect(sanitizeCsvCell('-50.00')).toBe("'-50.00");
    expect(sanitizeCsvCell('@evil')).toBe("'@evil");

    const doc = buildCsvDocument(['Reason', 'Amount'], [['=HYPERLINK("http://bad")', '100.00']]);
    expect(doc).toContain("'=HYPERLINK");
  });
});
