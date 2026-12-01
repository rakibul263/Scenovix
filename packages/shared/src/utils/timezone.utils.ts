export interface BranchLocalDateTimeParts {
  localDate: string;
  localTime: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export function isValidIanaTimeZone(timeZone: string): boolean {
  if (!timeZone || typeof timeZone !== 'string') {
    return false;
  }
  try {
    Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

function extractZonedParts(date: Date, timeZone: string): BranchLocalDateTimeParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(date);
  const map = new Map<string, string>();
  for (const part of parts) {
    map.set(part.type, part.value);
  }

  const year = Number(map.get('year') ?? 0);
  const month = Number(map.get('month') ?? 0);
  const day = Number(map.get('day') ?? 0);
  let hour = Number(map.get('hour') ?? 0);
  if (hour === 24) {
    hour = 0;
  }
  const minute = Number(map.get('minute') ?? 0);

  const localDate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const localTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  return {
    localDate,
    localTime,
    year,
    month,
    day,
    hour,
    minute,
  };
}

/**
 * Formats a UTC Date or ISO timestamp into branch-local date (`YYYY-MM-DD`) and time (`HH:mm`).
 */
export function utcToBranchLocalParts(
  input: Date | string,
  timeZone: string,
): BranchLocalDateTimeParts {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid timestamp provided for timezone conversion.');
  }
  const safeTz = isValidIanaTimeZone(timeZone) ? timeZone : 'UTC';
  return extractZonedParts(date, safeTz);
}

/**
 * Converts a branch-local wall-clock date (`YYYY-MM-DD`) and time (`HH:mm`) into a UTC Date,
 * using iterative `Intl.DateTimeFormat` offset refinement across DST boundaries.
 */
export function branchLocalToUtcDate(localDate: string, localTime: string, timeZone: string): Date {
  if (!isValidIanaTimeZone(timeZone)) {
    throw new Error(`Invalid IANA timezone: ${timeZone}`);
  }

  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate.trim());
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(localTime.trim());

  if (!dateMatch || !timeMatch) {
    throw new Error('Expected localDate (YYYY-MM-DD) and localTime (HH:mm).');
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    throw new Error('Out-of-range local date or time component.');
  }

  const targetWallMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let candidateMs = targetWallMs;

  for (let pass = 0; pass < 3; pass += 1) {
    const actualParts = extractZonedParts(new Date(candidateMs), timeZone);
    const actualWallMs = Date.UTC(
      actualParts.year,
      actualParts.month - 1,
      actualParts.day,
      actualParts.hour,
      actualParts.minute,
      0,
      0,
    );
    const delta = targetWallMs - actualWallMs;
    if (delta === 0) {
      break;
    }
    candidateMs += delta;
  }

  return new Date(candidateMs);
}
