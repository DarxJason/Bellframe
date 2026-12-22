import {
  DEFAULT_USER_SETTINGS,
  createDemoPublishedWeek,
  createScheduleCache,
  getDateInTimeZone,
  getCurrentWeekStart,
} from '@bellframe/core';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SCHOOL_TIMEZONE } from '../config';
import { STORAGE_KEYS } from '../storage/keys';
import { App } from './App';

const STORAGE_DELAY_MS = 12;

function percentile(values: readonly number[], quantile: number): number {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.ceil(sorted.length * quantile) - 1] ?? 0;
}

function installChromeStorage(expiresAt: number) {
  const weekStart = getCurrentWeekStart(new Date(), SCHOOL_TIMEZONE);
  const today = getDateInTimeZone(new Date(), SCHOOL_TIMEZONE);
  const week = createDemoPublishedWeek(weekStart);
  const activeWeek = {
    ...week,
    days: week.days.map((day) =>
      day.date === today
        ? {
            ...day,
            marker: { ...day.marker, isSchoolDay: true },
            blocks: [
              {
                id: 'active-now',
                name: 'Period 1P',
                type: 'class' as const,
                period: '1P',
                startTime: '00:00',
                endTime: '23:59',
                sortOrder: 10,
              },
            ],
          }
        : day,
    ),
  };
  const sessionStorage = new Map<string, unknown>();
  sessionStorage.set(STORAGE_KEYS.authSession, {
    accessToken: 'access', refreshToken: 'refresh', expiresAt,
    tokenType: 'bearer', user: { email: 'student@school.example', emailVerified: true },
    lastAuthenticatedAt: Date.now(), isMock: false,
  });
  const local = new Map<string, unknown>([
    [STORAGE_KEYS.scheduleCache, createScheduleCache(activeWeek, Date.now())],
    [STORAGE_KEYS.scheduleCacheOwner, 'public@school.example'],
    [STORAGE_KEYS.settings, DEFAULT_USER_SETTINGS],
    [STORAGE_KEYS.personalPeriodNames, DEFAULT_USER_SETTINGS.personalPeriodNames],
  ]);
  const sync = new Map<string, unknown>();
  const area = (values: Map<string, unknown>) => ({
    get: vi.fn(async (key: string | string[]) => {
      await new Promise((resolve) => setTimeout(resolve, STORAGE_DELAY_MS));
      const keys = Array.isArray(key) ? key : [key];
      return Object.fromEntries(keys.map((item) => [item, values.get(item)]));
    }),
    set: vi.fn(() => Promise.resolve()),
    remove: vi.fn(() => Promise.resolve()),
  });
  vi.stubGlobal('chrome', {
    storage: {
      local: area(local),
      session: area(sessionStorage),
      sync: area(sync),
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
}

async function measureTimer(): Promise<number> {
  const startedAt = performance.now();
  const view = render(<App />);
  await waitFor(() =>
    expect(view.container.querySelector('.bellframe-countdown__timer')).not.toBeNull(),
  );
  const duration = performance.now() - startedAt;
  cleanup();
  return duration;
}

describe('startup performance guardrails', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows a cached-session timer within the validated startup budget', async () => {
    for (let index = 0; index < 3; index += 1) {
      installChromeStorage(Date.now() + 3_600_000);
      vi.stubGlobal('fetch', vi.fn());
      await measureTimer();
    }
    const timings: number[] = [];
    for (let index = 0; index < 20; index += 1) {
      installChromeStorage(Date.now() + 3_600_000);
      vi.stubGlobal('fetch', vi.fn());
      timings.push(await measureTimer());
    }
    console.info(
      'AFTER_CACHED',
      JSON.stringify({ median: percentile(timings, 0.5), p95: percentile(timings, 0.95), timings }),
    );
    expect(percentile(timings, 0.95)).toBeLessThan(500);
  }, 30_000);

  it('does not start live validation when the local cache is fresh', async () => {
    installChromeStorage(Date.now() + 3_600_000);
    const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal('fetch', fetchMock);

    const view = render(<App />);
    await waitFor(() =>
      expect(view.container.querySelector('.bellframe-countdown__timer')).not.toBeNull(),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
