import { SCHOOL_TIMEZONE } from './constants';
import { IsoDateSchema, TimeOfDaySchema } from './contracts';

export type ZonedDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const twoDigits = (value: number): string => value.toString().padStart(2, '0');

const formatterCache = new Map<string, Intl.DateTimeFormat>();

const getPartsFormatter = (timezone: string): Intl.DateTimeFormat => {
  const cached = formatterCache.get(timezone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat('en-CA-u-ca-iso8601', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  formatterCache.set(timezone, formatter);
  return formatter;
};

export function isValidTimeZone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone }).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

export function getZonedDateParts(date: Date, timezone = SCHOOL_TIMEZONE): ZonedDateParts {
  if (!Number.isFinite(date.getTime())) throw new RangeError('Expected a valid Date');
  const values: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  for (const part of getPartsFormatter(timezone).formatToParts(date)) {
    if (part.type !== 'literal') values[part.type] = Number(part.value);
  }

  const { year, month, day, hour, minute, second } = values;
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    hour === undefined ||
    minute === undefined ||
    second === undefined
  ) {
    throw new RangeError(`Unable to resolve date parts for ${timezone}`);
  }
  return { year, month, day, hour, minute, second };
}

export function getDateInTimeZone(date: Date, timezone = SCHOOL_TIMEZONE): string {
  const parts = getZonedDateParts(date, timezone);
  return `${parts.year.toString().padStart(4, '0')}-${twoDigits(parts.month)}-${twoDigits(parts.day)}`;
}

export function parseIsoDate(date: string): { year: number; month: number; day: number } {
  const parsed = IsoDateSchema.parse(date);
  const [yearText, monthText, dayText] = parsed.split('-');
  return {
    year: Number(yearText),
    month: Number(monthText),
    day: Number(dayText),
  };
}

export function parseTimeOfDay(time: string): { hour: number; minute: number } {
  const parsed = TimeOfDaySchema.parse(time);
  const [hourText, minuteText] = parsed.split(':');
  return { hour: Number(hourText), minute: Number(minuteText) };
}

export function timeOfDayToSeconds(time: string): number {
  const { hour, minute } = parseTimeOfDay(time);
  return hour * 3600 + minute * 60;
}

export function addDaysToIsoDate(date: string, amount: number): string {
  if (!Number.isInteger(amount)) throw new RangeError('Day amount must be an integer');
  const { year, month, day } = parseIsoDate(date);
  const result = new Date(Date.UTC(year, month - 1, day + amount));
  return `${result.getUTCFullYear().toString().padStart(4, '0')}-${twoDigits(
    result.getUTCMonth() + 1,
  )}-${twoDigits(result.getUTCDate())}`;
}

/** Monday is 1 and Sunday is 7. */
export function getIsoDayOfWeek(date: string): number {
  const { year, month, day } = parseIsoDate(date);
  const sundayBased = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return sundayBased === 0 ? 7 : sundayBased;
}

export function getWeekStartForDate(date: string): string {
  return addDaysToIsoDate(date, 1 - getIsoDayOfWeek(date));
}

export function getCurrentWeekStart(now: Date = new Date(), timezone = SCHOOL_TIMEZONE): string {
  return getWeekStartForDate(getDateInTimeZone(now, timezone));
}

export function getWeekDates(weekStart: string): readonly string[] {
  const monday = getWeekStartForDate(weekStart);
  return Array.from({ length: 7 }, (_, index) => addDaysToIsoDate(monday, index));
}

export function isWeekendDate(date: string): boolean {
  return getIsoDayOfWeek(date) >= 6;
}

/**
 * Resolves a local wall-clock time to an instant using only the platform timezone
 * database. School schedules avoid ambiguous/nonexistent 02:00 transition times.
 */
export function zonedDateTimeToEpochMs(
  calendarDate: string,
  time: string,
  timezone = SCHOOL_TIMEZONE,
): number {
  const date = parseIsoDate(calendarDate);
  const clock = parseTimeOfDay(time);
  const desiredWallEpoch = Date.UTC(date.year, date.month - 1, date.day, clock.hour, clock.minute);
  let guess = desiredWallEpoch;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const resolved = getZonedDateParts(new Date(guess), timezone);
    const resolvedWallEpoch = Date.UTC(
      resolved.year,
      resolved.month - 1,
      resolved.day,
      resolved.hour,
      resolved.minute,
      resolved.second,
    );
    const correction = desiredWallEpoch - resolvedWallEpoch;
    if (correction === 0) return guess;
    guess += correction;
  }

  return guess;
}

export function findScheduleDayByDate<T extends { date: string }>(
  days: readonly T[],
  date: string,
): T | null {
  IsoDateSchema.parse(date);
  return days.find((day) => day.date === date) ?? null;
}

export function getCurrentScheduleDay<T extends { date: string }>(
  days: readonly T[],
  now: Date = new Date(),
  timezone = SCHOOL_TIMEZONE,
): T | null {
  return findScheduleDayByDate(days, getDateInTimeZone(now, timezone));
}
