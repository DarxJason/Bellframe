import {
  DEFAULT_USER_SETTINGS,
  createDemoPublishedWeek,
  createScheduleCache,
  getCurrentWeekStart,
} from '@bellframe/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SCHOOL_TIMEZONE } from '../config';
import { STORAGE_KEYS } from '../storage/keys';
import { loadLocalPopupBootstrap } from './bootstrap';
import { getUsableSession } from '../auth/oauth';

vi.mock('../auth/oauth', () => ({ getUsableSession: vi.fn() }));

function installStorage(values: Record<string, unknown>, delayMs = 0) {
  const get = vi.fn(async (keys: string[]) => {
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    return Object.fromEntries(keys.map((key) => [key, values[key]]));
  });
  const set = vi.fn(() => Promise.resolve());
  const remove = vi.fn(() => Promise.resolve());
  vi.stubGlobal('chrome', { storage: { local: { get, set, remove } } });
  return { get, set, remove };
}

describe('popup bootstrap', () => {
  beforeEach(() => vi.mocked(getUsableSession).mockResolvedValue(null));
  afterEach(() => vi.unstubAllGlobals());

  it('loads local settings and public cache without treating them as authentication', async () => {
    const now = new Date('2026-08-18T14:00:00.000Z');
    const weekStart = getCurrentWeekStart(now, SCHOOL_TIMEZONE);
    const cache = createScheduleCache(createDemoPublishedWeek(weekStart), now.getTime());
    const storage = installStorage({
      [STORAGE_KEYS.settings]: DEFAULT_USER_SETTINGS,
      [STORAGE_KEYS.personalPeriodNames]: DEFAULT_USER_SETTINGS.personalPeriodNames,
      [STORAGE_KEYS.scheduleCache]: cache,
      [STORAGE_KEYS.scheduleCacheOwner]: 'public@school.example',
    });

    const bootstrap = await loadLocalPopupBootstrap(now);

    expect(bootstrap.scheduleCache).toEqual(cache);
    expect(bootstrap.status).toEqual({ state: 'signed-out' });
    expect(storage.get).toHaveBeenCalledOnce();
    expect(storage.set).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('unlocks only when the OAuth service returns a verified usable session', async () => {
    const session = {
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresAt: Date.now() + 3_600_000,
      tokenType: 'bearer' as const,
      user: { email: 'student@school.example', emailVerified: true as const },
      lastAuthenticatedAt: Date.now(),
      isMock: false,
    };
    vi.mocked(getUsableSession).mockResolvedValue(session);
    installStorage({ [STORAGE_KEYS.settings]: DEFAULT_USER_SETTINGS });
    expect((await loadLocalPopupBootstrap()).status).toEqual({ state: 'authenticated', session });
  });

  it('waits for a delayed read without creating a storage waterfall', async () => {
    const storage = installStorage({}, 20);
    const bootstrap = await loadLocalPopupBootstrap(new Date('2026-08-18T14:00:00.000Z'));

    expect(bootstrap.settings).toEqual(DEFAULT_USER_SETTINGS);
    expect(storage.get).toHaveBeenCalledOnce();
  });

  it('falls back to defaults when local storage rejects', async () => {
    const get = vi.fn().mockRejectedValue(new Error('storage unavailable'));
    const set = vi.fn();
    const remove = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { get, set, remove } } });

    const bootstrap = await loadLocalPopupBootstrap(new Date('2026-08-18T14:00:00.000Z'));

    expect(bootstrap.settings).toEqual(DEFAULT_USER_SETTINGS);
    expect(bootstrap.scheduleCache).toBeNull();
    expect(get).toHaveBeenCalledOnce();
    expect(set).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});
