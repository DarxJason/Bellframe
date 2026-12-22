import { describe, expect, it } from 'vitest';

import {
  addDaysToIsoDate,
  findScheduleDayByDate,
  getCurrentScheduleDay,
  getCurrentWeekStart,
  getDateInTimeZone,
  getIsoDayOfWeek,
  getWeekDates,
  getWeekStartForDate,
  isValidTimeZone,
  isWeekendDate,
  timeOfDayToSeconds,
  zonedDateTimeToEpochMs,
} from './date-time';
import {
  formatBlockDuration,
  formatCountdown,
  formatFullDate,
  formatTime,
  formatTimeRange,
} from './formatters';

describe('school date helpers', () => {
  it('resolves the current date in New York across a UTC date boundary', () => {
    expect(getDateInTimeZone(new Date('2026-08-18T02:30:00Z'), 'America/New_York')).toBe(
      '2026-08-17',
    );
  });

  it('calculates Monday-through-Sunday school weeks', () => {
    expect(getCurrentWeekStart(new Date('2026-08-19T15:00:00Z'), 'America/New_York')).toBe(
      '2026-08-17',
    );
    expect(getWeekStartForDate('2026-08-23')).toBe('2026-08-17');
    expect(getWeekDates('2026-08-19')).toEqual([
      '2026-08-17',
      '2026-08-18',
      '2026-08-19',
      '2026-08-20',
      '2026-08-21',
      '2026-08-22',
      '2026-08-23',
    ]);
  });

  it('uses calendar arithmetic across months and leap years', () => {
    expect(addDaysToIsoDate('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysToIsoDate('2028-02-29', 1)).toBe('2028-03-01');
    expect(addDaysToIsoDate('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('reports ISO weekdays and weekends', () => {
    expect(getIsoDayOfWeek('2026-08-17')).toBe(1);
    expect(getIsoDayOfWeek('2026-08-23')).toBe(7);
    expect(isWeekendDate('2026-08-22')).toBe(true);
    expect(isWeekendDate('2026-08-21')).toBe(false);
  });

  it('finds only the exact published calendar date', () => {
    const days = [{ date: '2026-08-17', value: 'A' }];
    expect(findScheduleDayByDate(days, '2026-08-17')?.value).toBe('A');
    expect(findScheduleDayByDate(days, '2026-08-24')).toBeNull();
    expect(
      getCurrentScheduleDay(days, new Date('2026-08-17T14:00:00Z'), 'America/New_York')?.value,
    ).toBe('A');
  });

  it('validates timezone names and converts local school times to instants', () => {
    expect(isValidTimeZone('America/New_York')).toBe(true);
    expect(isValidTimeZone('Not/A_Zone')).toBe(false);
    expect(zonedDateTimeToEpochMs('2026-01-12', '08:00', 'America/New_York')).toBe(
      Date.parse('2026-01-12T13:00:00Z'),
    );
    expect(timeOfDayToSeconds('12:34')).toBe(45_240);
  });
});

describe('display formatters', () => {
  it('formats countdowns as MM:SS or H:MM:SS and clamps negatives', () => {
    expect(formatCountdown(23 * 60 + 41)).toBe('23:41');
    expect(formatCountdown(60 * 60 + 16 * 60 + 20)).toBe('1:16:20');
    expect(formatCountdown(-5)).toBe('00:00');
    expect(formatCountdown(23 * 60 + 1, false)).toBe('24 min');
    expect(formatCountdown(3600, false)).toBe('1 hr');
  });

  it('formats noon and midnight correctly in 12- and 24-hour modes', () => {
    expect(formatTime('00:00', '12h')).toBe('12:00 AM');
    expect(formatTime('12:00', '12h')).toBe('12:00 PM');
    expect(formatTime('15:07', '12h')).toBe('3:07 PM');
    expect(formatTime('03:07', '24h')).toBe('03:07');
  });

  it('formats ranges, durations, and exact dates', () => {
    expect(formatTimeRange('08:00', '08:48')).toBe('8:00 AM–8:48 AM');
    expect(formatBlockDuration('08:00', '09:15')).toBe('1 hr 15 min');
    expect(formatFullDate('2026-08-17')).toBe('Monday, August 17, 2026');
  });
});
