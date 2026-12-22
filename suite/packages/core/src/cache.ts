import { z } from 'zod';

import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_CACHE_EXPIRED_AFTER_MS,
  DEFAULT_CACHE_STALE_AFTER_MS,
} from './constants';
import { PublishedWeekSchema, type PublishedWeek } from './contracts';

export const ScheduleCacheSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    data: PublishedWeekSchema,
    fetchedAtMs: z.number().int().nonnegative(),
    validatedAtMs: z.number().int().nonnegative(),
    etag: z.string().trim().min(1).max(500).optional(),
  })
  .strict();
export type ScheduleCache = z.infer<typeof ScheduleCacheSchema>;

export type CacheFreshness = {
  status: 'fresh' | 'stale' | 'expired';
  ageMs: number;
  stale: boolean;
  expired: boolean;
};

export function createScheduleCache(
  data: PublishedWeek,
  fetchedAtMs = Date.now(),
  etag?: string,
): ScheduleCache {
  const base = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    data: PublishedWeekSchema.parse(data),
    fetchedAtMs,
    validatedAtMs: fetchedAtMs,
  } as const;
  return ScheduleCacheSchema.parse(etag === undefined ? base : { ...base, etag });
}

export function parseScheduleCache(input: unknown): ScheduleCache | null {
  const result = ScheduleCacheSchema.safeParse(input);
  return result.success ? result.data : null;
}

export function getCacheFreshness(
  cache: ScheduleCache,
  nowMs = Date.now(),
  staleAfterMs = DEFAULT_CACHE_STALE_AFTER_MS,
  expiredAfterMs = DEFAULT_CACHE_EXPIRED_AFTER_MS,
): CacheFreshness {
  if (staleAfterMs < 0 || expiredAfterMs < staleAfterMs) {
    throw new RangeError('Cache freshness thresholds are invalid');
  }
  const ageMs = Math.max(0, nowMs - cache.validatedAtMs);
  const expired = ageMs >= expiredAfterMs;
  const stale = ageMs >= staleAfterMs;
  return { status: expired ? 'expired' : stale ? 'stale' : 'fresh', ageMs, stale, expired };
}

export function isCacheStale(
  cache: ScheduleCache,
  nowMs = Date.now(),
  staleAfterMs = DEFAULT_CACHE_STALE_AFTER_MS,
): boolean {
  return getCacheFreshness(cache, nowMs, staleAfterMs).stale;
}

export function touchScheduleCache(
  cache: ScheduleCache,
  validatedAtMs = Date.now(),
  etag = cache.etag,
): ScheduleCache {
  const updated = { ...cache, validatedAtMs };
  if (etag !== undefined) return ScheduleCacheSchema.parse({ ...updated, etag });
  return ScheduleCacheSchema.parse({
    schemaVersion: updated.schemaVersion,
    data: updated.data,
    fetchedAtMs: updated.fetchedAtMs,
    validatedAtMs: updated.validatedAtMs,
  });
}

/** Rejects malformed responses and never displaces a newer valid publication. */
export function selectValidCacheUpdate(
  current: ScheduleCache | null,
  response: unknown,
  fetchedAtMs = Date.now(),
  etag?: string,
): ScheduleCache | null {
  const parsed = PublishedWeekSchema.safeParse(response);
  if (!parsed.success) return current;
  const candidate = createScheduleCache(parsed.data, fetchedAtMs, etag);
  if (!current) return candidate;
  const currentPublished = Date.parse(current.data.publishedAt);
  const nextPublished = Date.parse(candidate.data.publishedAt);
  if (nextPublished < currentPublished) return current;
  if (nextPublished === currentPublished && candidate.data.version === current.data.version) {
    return touchScheduleCache(current, fetchedAtMs, etag ?? current.etag);
  }
  return candidate;
}
