import type { TimeFormat } from './contracts';
import { parseIsoDate, parseTimeOfDay, timeOfDayToSeconds } from './date-time';

export function formatCountdown(seconds: number, showSeconds = true): string {
  const safeSeconds = Math.max(0, Math.ceil(Number.isFinite(seconds) ? seconds : 0));
  if (!showSeconds) {
    const totalMinutes = Math.ceil(safeSeconds / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours === 0) return `${totalMinutes} min`;
    return minutes === 0 ? `${hours} hr` : `${hours} hr ${minutes} min`;
  }

  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainder = safeSeconds % 60;
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${remainder
      .toString()
      .padStart(2, '0')}`;
  }
  return `${minutes.toString().padStart(2, '0')}:${remainder.toString().padStart(2, '0')}`;
}

export function formatTime(time: string, format: TimeFormat = '12h'): string {
  const { hour, minute } = parseTimeOfDay(time);
  if (format === '24h')
    return `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
  const suffix = hour < 12 ? 'AM' : 'PM';
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minute.toString().padStart(2, '0')} ${suffix}`;
}

export function formatTimeRange(
  startTime: string,
  endTime: string,
  format: TimeFormat = '12h',
): string {
  return `${formatTime(startTime, format)}–${formatTime(endTime, format)}`;
}

export function formatBlockDuration(startTime: string, endTime: string): string {
  const durationMinutes = Math.max(
    0,
    Math.round((timeOfDayToSeconds(endTime) - timeOfDayToSeconds(startTime)) / 60),
  );
  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} hr` : `${hours} hr ${minutes} min`;
}

export function formatFullDate(date: string, locale = 'en-US'): string {
  const { year, month, day } = parseIsoDate(date);
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatSyncTime(epochMs: number, locale = 'en-US'): string {
  if (!Number.isFinite(epochMs)) return 'Never';
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(epochMs));
}
