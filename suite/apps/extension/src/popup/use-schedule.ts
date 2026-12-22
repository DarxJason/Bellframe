import { getCurrentWeekStart, type PublishedWeek, type ScheduleCache } from '@bellframe/core';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  shouldRefreshSchedule,
  snapshotFromCache,
  type ScheduleSnapshot,
} from '../api/schedule-state';
import type { ExtensionSession } from '../auth/types';
import { createPublicSession } from '../auth/public-session';
import { SCHOOL_TIMEZONE } from '../config';
import { subscribeToScheduleCache } from '../storage/schedule-cache';
import { markPopupPerformance } from './performance';

export type ScheduleViewState = {
  phase: 'loading' | 'ready' | 'refreshing' | 'error';
  snapshot: ScheduleSnapshot | null;
  error: string | null;
};

type CacheOverride = { cache: ScheduleCache | null };

export function useSchedule(
  session: ExtensionSession,
  onAuthExpired: () => void,
  initialCache: ScheduleCache | null,
) {
  const sessionRef = useRef(session);
  const initialRefreshStarted = useRef(false);
  const [state, setState] = useState<ScheduleViewState>({
    phase: initialCache ? 'ready' : 'loading',
    snapshot: initialCache ? snapshotFromCache(initialCache) : null,
    error: null,
  });

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const refresh = useCallback(
    async (showRefreshing = true, cacheOverride?: CacheOverride, force = false) => {
      if (showRefreshing) {
        setState((current) => ({
          ...current,
          phase: current.snapshot ? 'refreshing' : 'loading',
          error: null,
        }));
      }
      try {
        markPopupPerformance('bellframe:revalidation-started');
        const { syncCurrentWeek } = await import('../api/schedule-sync');
        const result = await syncCurrentWeek({
          // Published school schedules and preferences remain device-local,
          // independently of the account used to unlock the extension.
          session: createPublicSession(),
          force,
          ...(cacheOverride ? { cache: cacheOverride.cache } : {}),
        });
        setState({ phase: 'ready', snapshot: result.snapshot, error: null });
      } catch (error) {
        if (
          error instanceof Error &&
          'kind' in error &&
          (error.kind === 'auth' || error.kind === 'forbidden') &&
          !sessionRef.current.isPublic
        ) {
          onAuthExpired();
          return;
        }
        const message =
          error instanceof Error ? error.message : 'The schedule could not be loaded.';
        setState((current) => ({
          phase: current.snapshot ? 'ready' : 'error',
          snapshot: current.snapshot,
          error: message,
        }));
      } finally {
        markPopupPerformance('bellframe:revalidation-complete');
      }
    },
    [onAuthExpired],
  );

  useEffect(() => {
    if (initialRefreshStarted.current) return;
    if (initialCache && !shouldRefreshSchedule(initialCache)) {
      initialRefreshStarted.current = true;
      markPopupPerformance('bellframe:revalidation-skipped');
      return;
    }
    const beginRefresh = () => {
      if (initialRefreshStarted.current) return;
      initialRefreshStarted.current = true;
      void refresh(false, { cache: initialCache });
    };

    if (!initialCache) {
      beginRefresh();
      return;
    }

    // Cached content gets the first paint. Revalidation begins on the next frame and never gates it.
    const frame = requestAnimationFrame(beginRefresh);
    return () => cancelAnimationFrame(frame);
  }, [initialCache, refresh]);

  useEffect(
    () =>
      subscribeToScheduleCache((cache) => {
        const now = new Date();
        if (cache.data.weekStart !== getCurrentWeekStart(now, SCHOOL_TIMEZONE)) return;

        setState({
          phase: 'ready',
          snapshot: snapshotFromCache(cache, now.getTime(), 'live'),
          error: null,
        });
      }),
    [],
  );

  return { ...state, refresh: () => refresh(true, undefined, true) };
}

export function findDay(week: PublishedWeek, date: string) {
  return week.days.find((day) => day.date === date) ?? week.days[0] ?? null;
}
