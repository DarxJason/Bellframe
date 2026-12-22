import { getCurrentWeekStart, type PublishedWeek, type ScheduleCache } from '@bellframe/core';

import { SCHOOL_TIMEZONE } from '../config';

export const SCHEDULE_STALE_AFTER_MS = 30 * 60 * 1000;

export type ScheduleSource = 'live' | 'cache' | 'offline';

export type ScheduleSnapshot = {
  data: PublishedWeek;
  fetchedAt: number;
  etag?: string;
  source: ScheduleSource;
  stale: boolean;
  message?: string;
};

export function matchingCurrentWeekCache(
  cache: ScheduleCache | null,
  now = new Date(),
): ScheduleCache | null {
  const weekStart = getCurrentWeekStart(now, SCHOOL_TIMEZONE);
  return cache?.data.weekStart === weekStart ? cache : null;
}

export function shouldRefreshSchedule(cache: ScheduleCache | null, now = new Date()): boolean {
  const matchingCache = matchingCurrentWeekCache(cache, now);
  if (!matchingCache) return true;
  return Math.max(0, now.getTime() - matchingCache.validatedAtMs) >= SCHEDULE_STALE_AFTER_MS;
}

export function snapshotFromCache(
  cache: ScheduleCache,
  now = Date.now(),
  source: ScheduleSource = 'cache',
  message?: string,
): ScheduleSnapshot {
  return {
    data: cache.data,
    fetchedAt: cache.validatedAtMs,
    ...(cache.etag ? { etag: cache.etag } : {}),
    source,
    stale: Math.max(0, now - cache.validatedAtMs) >= SCHEDULE_STALE_AFTER_MS,
    ...(message ? { message } : {}),
  };
}
