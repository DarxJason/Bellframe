import {
  createDemoPublishedWeek,
  getCurrentWeekStart,
  type ScheduleCache,
} from '@bellframe/core';
import type { PublishedWeek } from '@bellframe/core/contracts';

import { AUTH_MOCK_ENABLED, SCHOOL_TIMEZONE } from '../config';
import { getUsableSession } from '../auth/oauth';
import { isSameAuthSession, withAuthSessionLock } from '../auth/auth-lock';
import { readSession } from '../auth/session-storage';
import type { ExtensionSession } from '../auth/types';
import { readScheduleCache, writeScheduleCache } from '../storage/schedule-cache';
import { fetchPublishedWeek, ScheduleRequestError } from './schedule-client';
import {
  matchingCurrentWeekCache,
  shouldRefreshSchedule,
  snapshotFromCache,
  type ScheduleSnapshot,
} from './schedule-state';

export {
  SCHEDULE_STALE_AFTER_MS,
  matchingCurrentWeekCache,
  shouldRefreshSchedule,
  snapshotFromCache,
} from './schedule-state';
export type { ScheduleSnapshot, ScheduleSource } from './schedule-state';
const SCHEDULE_SYNC_LOCK_PREFIX = 'bellframe.schedule-sync.v1';

type ScheduleSyncResult = { snapshot: ScheduleSnapshot; session: ExtensionSession };

type LockManagerLike = {
  request<T>(
    name: string,
    options: { mode: 'exclusive'; ifAvailable: true },
    callback: (lock: object | null) => Promise<T>,
  ): Promise<T>;
};

const syncsInFlight = new Map<string, Promise<ScheduleSyncResult>>();

function cacheMatches(cache: ScheduleCache | null, weekStart: string): cache is ScheduleCache {
  return cache?.data.weekStart === weekStart;
}

async function writeCacheForCurrentSession(
  session: ExtensionSession,
  data: PublishedWeek,
  etag: string | undefined,
  fetchedAt: number,
  updateStartup: boolean,
): Promise<ScheduleCache> {
  return withAuthSessionLock(async () => {
    if (!isSameAuthSession(await readSession(), session)) {
      throw new ScheduleRequestError('Your Bellframe session has expired.', 'auth', 401);
    }
    return writeScheduleCache(data, etag, fetchedAt, {
      updateStartup,
      accountEmail: session.user.email,
    });
  });
}

function readCacheForSession(session: ExtensionSession): Promise<ScheduleCache | null> {
  return readScheduleCache({
    migrateLegacy: !session.isPublic,
    accountEmail: session.user.email,
    public: Boolean(session.isPublic),
  });
}

export async function getCachedCurrentWeek(now = new Date()): Promise<ScheduleSnapshot | null> {
  const cache = await readScheduleCache();
  const matchingCache = matchingCurrentWeekCache(cache, now);
  return matchingCache ? snapshotFromCache(matchingCache, now.getTime()) : null;
}

async function fetchCurrentWeek(
  session: ExtensionSession,
  now: Date,
  weekStart: string,
  matchingCache: ScheduleCache | null,
  updateStartup: boolean,
): Promise<ScheduleSyncResult> {
  if (session.isMock || (AUTH_MOCK_ENABLED && session.isPublic)) {
    const demo = createDemoPublishedWeek(weekStart);
    const demoCache = await writeScheduleCache(demo, `W/"${demo.version}"`, now.getTime(), {
      updateStartup,
      accountEmail: session.user.email,
    });
    return {
      snapshot: snapshotFromCache(demoCache, now.getTime(), 'live'),
      session,
    };
  }

  try {
    const response = await fetchPublishedWeek(weekStart, session, matchingCache?.etag);
    if (response.status === 'not-modified') {
      if (!matchingCache) {
        throw new ScheduleRequestError(
          'The server reported no changes but Bellframe has no valid cache.',
          'invalid-response',
        );
      }
      if (session.isPublic) {
        const updatedCache = await writeScheduleCache(
          matchingCache.data,
          response.etag ?? matchingCache.etag,
          now.getTime(),
          { updateStartup, accountEmail: session.user.email },
        );
        return { snapshot: snapshotFromCache(updatedCache, now.getTime(), 'live'), session };
      }
      const updatedCache = await writeCacheForCurrentSession(
        response.session,
        matchingCache.data,
        response.etag ?? matchingCache.etag,
        now.getTime(),
        updateStartup,
      );
      return {
        snapshot: snapshotFromCache(updatedCache, now.getTime(), 'live'),
        session: response.session,
      };
    }

    if (response.data.weekStart !== weekStart) {
      throw new ScheduleRequestError(
        'The schedule service returned the wrong week.',
        'invalid-response',
      );
    }
    if (session.isPublic) {
      const updatedCache = await writeScheduleCache(
        response.data,
        response.etag,
        now.getTime(),
        { updateStartup, accountEmail: session.user.email },
      );
      return {
        snapshot: snapshotFromCache(updatedCache, now.getTime(), 'live'),
        session,
      };
    }
    const updatedCache = await writeCacheForCurrentSession(
      response.session,
      response.data,
      response.etag,
      now.getTime(),
      updateStartup,
    );
    return {
      snapshot: snapshotFromCache(updatedCache, now.getTime(), 'live'),
      session: response.session,
    };
  } catch (error) {
    if (
      error instanceof ScheduleRequestError &&
      (error.kind === 'auth' || error.kind === 'forbidden')
    ) {
      throw error;
    }
    if (!matchingCache) throw error;

    const message =
      error instanceof ScheduleRequestError && error.kind === 'invalid-response'
        ? 'The latest response was invalid. Showing your last verified schedule.'
        : 'You appear to be offline. Showing your saved schedule.';
    return {
      snapshot: snapshotFromCache(matchingCache, now.getTime(), 'offline', message),
      session,
    };
  }
}

async function runWithScheduleLock(
  key: string,
  onBusy: () => Promise<ScheduleSyncResult>,
  action: (crossContextLocked: boolean) => Promise<ScheduleSyncResult>,
): Promise<ScheduleSyncResult> {
  const lockManager = (globalThis as unknown as { navigator?: { locks?: unknown } }).navigator
    ?.locks as LockManagerLike | undefined;
  if (!lockManager) return action(false);

  return lockManager.request(
    `${SCHEDULE_SYNC_LOCK_PREFIX}:${key}`,
    { mode: 'exclusive', ifAvailable: true },
    (lock) => (lock ? action(true) : onBusy()),
  );
}

export async function syncCurrentWeek(
  options: {
    session?: ExtensionSession;
    now?: Date;
    cache?: ScheduleCache | null;
    force?: boolean;
  } = {},
): Promise<ScheduleSyncResult> {
  const now = options.now ?? new Date();
  const weekStart = getCurrentWeekStart(now, SCHOOL_TIMEZONE);
  const hasCacheOverride = Object.hasOwn(options, 'cache');
  const session = options.session ?? (await getUsableSession(now.getTime()));
  const cache = hasCacheOverride
    ? (options.cache ?? null)
    : await readScheduleCache({
        migrateLegacy: Boolean(session && !session.isPublic),
        ...(session ? { accountEmail: session.user.email } : {}),
        public: Boolean(session?.isPublic),
      });
  const matchingCache = cacheMatches(cache, weekStart) ? cache : null;

  if (!session) {
    throw new ScheduleRequestError('Sign in again to refresh the schedule.', 'auth', 401);
  }

  if (!options.force && matchingCache && !shouldRefreshSchedule(matchingCache, now)) {
    return { snapshot: snapshotFromCache(matchingCache, now.getTime()), session };
  }

  const key = `${session.user.email.trim().toLowerCase()}:${weekStart}`;
  const existing = syncsInFlight.get(key);
  if (existing) return existing;

  const baselineValidatedAt = matchingCache?.validatedAtMs ?? -1;
  const sync = runWithScheduleLock(
    key,
    async () => {
      const latest =
        matchingCurrentWeekCache(await readCacheForSession(session), now) ?? matchingCache;
      if (latest) {
        return {
          snapshot: snapshotFromCache(
            latest,
            now.getTime(),
            'cache',
            'A schedule refresh is already running.',
          ),
          session,
        };
      }
      throw new ScheduleRequestError('A schedule refresh is already running.', 'network');
    },
    async (crossContextLocked) => {
      const storedCache = crossContextLocked
        ? matchingCurrentWeekCache(await readCacheForSession(session), now)
        : matchingCache;
      if (
        storedCache &&
        (storedCache.validatedAtMs > baselineValidatedAt ||
          (!options.force && !shouldRefreshSchedule(storedCache, now)))
      ) {
        return { snapshot: snapshotFromCache(storedCache, now.getTime()), session };
      }
      return fetchCurrentWeek(
        session,
        now,
        weekStart,
        storedCache ?? matchingCache,
        !hasCacheOverride,
      );
    },
  );
  syncsInFlight.set(key, sync);
  try {
    return await sync;
  } finally {
    if (syncsInFlight.get(key) === sync) syncsInFlight.delete(key);
  }
}
