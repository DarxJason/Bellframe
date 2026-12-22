import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDemoPublishedWeek, createScheduleCache } from '@bellframe/core';

import type { ExtensionSession } from '../auth/types';
import { createPublicSession } from '../auth/public-session';
import { clearFallbackStorage, getStoredValue } from '../storage/chrome-storage';
import { readScheduleCache } from '../storage/schedule-cache';
import { clearSession, writeSession } from '../auth/session-storage';
import { STORAGE_KEYS } from '../storage/keys';
import {
  SCHEDULE_STALE_AFTER_MS,
  shouldRefreshSchedule,
  syncCurrentWeek,
} from './schedule-sync';

const mockSession: ExtensionSession = {
  accessToken: 'development-mock-access-token',
  refreshToken: 'development-mock-refresh-token',
  expiresAt: 2_000_000_000_000,
  tokenType: 'bearer',
  user: { email: 'student@school.example', emailVerified: true },
  lastAuthenticatedAt: 1,
  isMock: true,
};

const signedInSession: ExtensionSession = {
  accessToken: 'signed-in-access-token',
  refreshToken: 'signed-in-refresh-token',
  expiresAt: 2_000_000_000_000,
  tokenType: 'bearer',
  user: { email: 'student@school.example', emailVerified: true },
  lastAuthenticatedAt: 1,
  isMock: false,
};

describe('schedule synchronization', () => {
  beforeEach(() => clearFallbackStorage());
  afterEach(() => vi.unstubAllGlobals());

  it('builds and caches an isolated demo week without a network request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const result = await syncCurrentWeek({
      session: mockSession,
      now: new Date('2026-08-18T14:00:00.000Z'),
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.snapshot.data.weekStart).toBe('2026-08-17');
    expect(result.snapshot.data.days).toHaveLength(7);
    expect(result.snapshot.source).toBe('live');
    expect(
      (await readScheduleCache({ accountEmail: mockSession.user.email }))?.data.version,
    ).toBe(result.snapshot.data.version);
  });

  it('performs zero work for a current-week cache inside the 30-minute TTL', async () => {
    const now = new Date('2026-08-18T14:00:00.000Z');
    const cache = createScheduleCache(
      createDemoPublishedWeek('2026-08-17'),
      now.getTime() - SCHEDULE_STALE_AFTER_MS + 1,
      '"fresh"',
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    expect(shouldRefreshSchedule(cache, now)).toBe(false);
    const result = await syncCurrentWeek({ session: mockSession, now, cache });

    expect(result.snapshot.source).toBe('cache');
    expect(result.snapshot.stale).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('persists a successful public 200 response for the next popup', async () => {
    const now = new Date('2026-08-18T14:00:00.000Z');
    const publicSession = createPublicSession(now.getTime());
    const week = createDemoPublishedWeek('2026-08-17');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(week), {
          status: 200,
          headers: { 'Content-Type': 'application/json', ETag: '"public-200"' },
        }),
      ),
    );

    await writeSession(signedInSession);
    const result = await syncCurrentWeek({ session: publicSession, now, cache: null });

    expect(result.snapshot.source).toBe('live');
    expect(vi.mocked(fetch).mock.calls[0]?.[1]?.headers).toMatchObject({
      Authorization: 'Bearer signed-in-access-token',
    });
    await expect(
      readScheduleCache({ accountEmail: publicSession.user.email, public: true }),
    ).resolves.toMatchObject({ validatedAtMs: now.getTime(), etag: '"public-200"' });
  });

  it('persists the validation time and ETag from a public 304 response', async () => {
    const now = new Date('2026-08-18T14:00:00.000Z');
    const publicSession = createPublicSession(now.getTime());
    const stale = createScheduleCache(
      createDemoPublishedWeek('2026-08-17'),
      now.getTime() - SCHEDULE_STALE_AFTER_MS - 1,
      '"public-stale"',
    );
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(null, { status: 304, headers: { ETag: '"public-fresh"' } }),
      ),
    );

    await writeSession(signedInSession);
    const result = await syncCurrentWeek({ session: publicSession, now, cache: stale });

    expect(result.snapshot.fetchedAt).toBe(now.getTime());
    await expect(
      readScheduleCache({ accountEmail: publicSession.user.email, public: true }),
    ).resolves.toMatchObject({ validatedAtMs: now.getTime(), etag: '"public-fresh"' });
  });

  it('does not request the schedule without a signed-in session', async () => {
    const now = new Date('2026-08-18T14:00:00.000Z');
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await expect(
      syncCurrentWeek({ session: createPublicSession(now.getTime()), now, cache: null }),
    ).rejects.toMatchObject({ kind: 'auth' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('treats the TTL boundary as stale', () => {
    const now = new Date('2026-08-18T14:00:00.000Z');
    const cache = createScheduleCache(
      createDemoPublishedWeek('2026-08-17'),
      now.getTime() - SCHEDULE_STALE_AFTER_MS,
    );

    expect(shouldRefreshSchedule(cache, now)).toBe(true);
  });

  it('reuses a supplied bootstrap cache without reading session storage again', async () => {
    const localGet = vi.fn(() => Promise.resolve({}));
    const sessionGet = vi.fn(() => Promise.resolve({}));
    const localSet = vi.fn(() => Promise.resolve());
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: localGet,
          set: localSet,
          remove: vi.fn(() => Promise.resolve()),
        },
        session: {
          get: sessionGet,
          set: vi.fn(() => Promise.resolve()),
          remove: vi.fn(() => Promise.resolve()),
        },
      },
    });

    await syncCurrentWeek({
      session: mockSession,
      now: new Date('2026-08-18T14:00:00.000Z'),
      cache: null,
    });

    expect(localGet).not.toHaveBeenCalled();
    expect(sessionGet).not.toHaveBeenCalled();
    expect(localSet).toHaveBeenCalledOnce();
  });

  it('does not restore protected cache after another context logs out during a fetch', async () => {
    const activeSession: ExtensionSession = {
      ...mockSession,
      accessToken: 'production-access-token',
      refreshToken: 'production-refresh-token',
      user: { email: 'student@school.example', emailVerified: true },
      isMock: false,
    };
    await writeSession(activeSession);
    let resolveFetch!: (response: Response) => void;
    const fetchStarted = new Promise<void>((resolve) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation(
          () =>
            new Promise<Response>((resolveResponse) => {
              resolveFetch = resolveResponse;
              resolve();
            }),
        ),
      );
    });

    const sync = syncCurrentWeek({
      session: activeSession,
      now: new Date('2026-08-18T14:00:00.000Z'),
    });
    await fetchStarted;
    await clearSession();
    const week = createDemoPublishedWeek('2026-08-17');
    resolveFetch(
      new Response(JSON.stringify(week), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ETag: '"week-race"' },
      }),
    );

    await expect(sync).rejects.toMatchObject({ kind: 'auth', status: 401 });
    await expect(readScheduleCache()).resolves.toBeNull();
    await expect(
      getStoredValue('local', STORAGE_KEYS.popupStartup),
    ).resolves.toBeUndefined();
  });

  it('reuses one in-flight request across rapid sync calls', async () => {
    const now = new Date('2026-08-18T14:00:00.000Z');
    const activeSession: ExtensionSession = {
      ...mockSession,
      accessToken: 'dedupe-access-token',
      refreshToken: 'dedupe-refresh-token',
      lastAuthenticatedAt: now.getTime(),
      isMock: false,
    };
    await writeSession(activeSession);
    const staleCache = createScheduleCache(
      createDemoPublishedWeek('2026-08-17'),
      now.getTime() - SCHEDULE_STALE_AFTER_MS - 1,
      '"stale"',
    );
    let resolveFetch!: (response: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const first = syncCurrentWeek({ session: activeSession, now, cache: staleCache });
    const second = syncCurrentWeek({ session: activeSession, now, cache: staleCache });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    resolveFetch(new Response(null, { status: 304, headers: { ETag: '"fresh"' } }));

    const [firstResult, secondResult] = await Promise.all([first, second]);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(firstResult.snapshot.fetchedAt).toBe(now.getTime());
    expect(secondResult.snapshot.fetchedAt).toBe(now.getTime());
  });

  it('skips a cross-context request when another refresh owns the Web Lock', async () => {
    const now = new Date('2026-08-18T14:00:00.000Z');
    const staleCache = createScheduleCache(
      createDemoPublishedWeek('2026-08-17'),
      now.getTime() - SCHEDULE_STALE_AFTER_MS - 1,
      '"stale"',
    );
    const request = vi.fn(
      async (
        _name: string,
        _options: { mode: 'exclusive'; ifAvailable: true },
        callback: (lock: object | null) => Promise<unknown>,
      ) => callback(null),
    );
    vi.stubGlobal('navigator', { locks: { request } });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const result = await syncCurrentWeek({ session: mockSession, now, cache: staleCache });

    expect(request).toHaveBeenCalledWith(
      expect.stringContaining('student@school.example:2026-08-17'),
      { mode: 'exclusive', ifAvailable: true },
      expect.any(Function),
    );
    expect(result.snapshot.message).toBe('A schedule refresh is already running.');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('lets manual refresh bypass a fresh cache', async () => {
    const now = new Date('2026-08-18T14:00:00.000Z');
    const activeSession: ExtensionSession = {
      ...mockSession,
      accessToken: 'manual-access-token',
      refreshToken: 'manual-refresh-token',
      lastAuthenticatedAt: now.getTime(),
      isMock: false,
    };
    await writeSession(activeSession);
    const freshCache = createScheduleCache(
      createDemoPublishedWeek('2026-08-17'),
      now.getTime(),
      '"fresh"',
    );
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 304 }));
    vi.stubGlobal('fetch', fetchMock);

    await syncCurrentWeek({ session: activeSession, now, cache: freshCache, force: true });

    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
