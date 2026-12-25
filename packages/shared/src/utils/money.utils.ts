/**
 * Exact decimal arithmetic helpers operating in integer minor units (e.g., cents / paisa).
 * Avoids IEEE-754 floating-point rounding drift in pricing, discounts, taxes, and payment verification.
 */

const DECIMAL_RE = /^-?\d+(?:\.\d{1,4})?$/;

export function parseDecimalToMinorUnits(value: string | number | null | undefined): bigint {
  if (value === null || value === undefined) {
    return 0n;
  }

  const normalized = typeof value === 'number' ? value.toFixed(2) : value.trim();
  if (!normalized || !DECIMAL_RE.test(normalized)) {
    throw new Error(`Invalid monetary decimal value: ${String(value)}`);
  }

  const negative = normalized.startsWith('-');
  const unsigned = negative ? normalized.slice(1) : normalized;
  const [wholePart = '0', fracPart = ''] = unsigned.split('.');

  const paddedFrac = `${fracPart}00`.slice(0, 2);
  const units = BigInt(wholePart) * 100n + BigInt(paddedFrac);
  return negative ? -units : units;
}

export function formatMinorUnitsToDecimal(minorUnits: bigint): string {
  const negative = minorUnits < 0n;
  const abs = negative ? -minorUnits : minorUnits;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${frac}`;
}

export function addMinorUnits(a: bigint, b: bigint): bigint {
  return a + b;
}

export function subtractMinorUnits(a: bigint, b: bigint): bigint {
  return a - b;
}

export function clampNonNegativeMinorUnits(value: bigint): bigint {
  return value < 0n ? 0n : value;
}

/**
 * Computes percentage of minor units using round-half-up arithmetic:
 * e.g. 5.50% of 10000 -> 550 minor units (5.50).
 */
export function computePercentageMinorUnits(
  baseMinorUnits: bigint,
  percentDecimal: string,
): bigint {
  if (baseMinorUnits <= 0n) {
    return 0n;
  }
  const normalized = percentDecimal.trim();
  if (!DECIMAL_RE.test(normalized)) {
    throw new Error(`Invalid percentage decimal value: ${percentDecimal}`);
  }
  const percentBasisPoints = parseDecimalToMinorUnits(normalized); // 1% = 100, 100% = 10000
  if (percentBasisPoints <= 0n) {
    return 0n;
  }
  // base * percentBasisPoints / 10000 with half-up rounding
  return (baseMinorUnits * percentBasisPoints + 5000n) / 10000n;
}

export function decimalAmountsEqual(a: string | number, b: string | number): boolean {
  return parseDecimalToMinorUnits(a) === parseDecimalToMinorUnits(b);
}

/**
 * Formats any monetary value into clean integer Bangladesh Taka (`৳350`, `৳1,250`)
 * with zero floating-point / `.00` fractional digits for UI presentation.
 */
export function toWholeTakaNumber(value: string | number | bigint | null | undefined): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  if (typeof value === 'bigint') {
    const abs = value < 0n ? -value : value;
    const rounded = Number((abs + 50n) / 100n);
    return value < 0n ? -rounded : rounded;
  }
  const num = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(num)) {
    return 0;
  }
  return Math.round(num);
}

export function formatMoney(
  value: string | number | bigint | null | undefined,
  _currency?: string | null,
): string {
  const whole = toWholeTakaNumber(value);
  const absFormatted = Math.abs(whole).toLocaleString('en-US');
  return whole < 0 ? `-৳${absFormatted}` : `৳${absFormatted}`;
}
