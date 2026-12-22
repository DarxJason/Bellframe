import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createDemoPublishedWeek, getCurrentWeekStart } from '@bellframe/core';

import { SCHOOL_TIMEZONE } from '../config';
import {
  clearFallbackStorage,
  getStoredValue,
  setStoredValue,
} from '../storage/chrome-storage';
import { STORAGE_KEYS } from '../storage/keys';
import { writeScheduleCache } from '../storage/schedule-cache';
import { readSession, writeSession } from './session-storage';
import type { ExtensionSession } from './types';
import {
  createPkceChallenge,
  createPkceVerifier,
  getLocallyTrustedSession,
  getUsableSession,
  parseOAuthCallback,
  refreshSession,
  signIn,
  signOut,
} from './oauth';

const now = Date.UTC(2026, 6, 29, 12);

function session(overrides: Partial<ExtensionSession> = {}): ExtensionSession {
  return {
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    expiresAt: now + 60 * 60 * 1000,
    tokenType: 'bearer',
    user: { email: 'student@school.example', emailVerified: true },
    lastAuthenticatedAt: now,
    isMock: false,
    ...overrides,
  };
}

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
});

afterEach(() => {
  clearFallbackStorage();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Google OAuth bridge', () => {
  it('creates a high-entropy PKCE verifier and challenge', async () => {
    const verifier = createPkceVerifier();
    const challenge = await createPkceChallenge(verifier);
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{86}$/);
    expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('rejects callback origin, state, and malformed response mismatches', () => {
    expect(() =>
      parseOAuthCallback(
        'https://attacker.chromiumapp.org/oauth2?code=code&state=state',
        'https://extension.chromiumapp.org/oauth2',
        'state',
      ),
    ).toThrow('unexpected address');
    expect(() =>
      parseOAuthCallback(
        'https://extension.chromiumapp.org/oauth2?code=code&state=wrong',
        'https://extension.chromiumapp.org/oauth2',
        'state',
      ),
    ).toThrow('could not be verified');
    expect(() =>
      parseOAuthCallback(
        'https://extension.chromiumapp.org/oauth2?error=access_denied&state=state',
        'https://extension.chromiumapp.org/oauth2',
        'state',
      ),
    ).toThrow('access_denied');
  });

  it('uses chrome.identity and never sends a client-provided email', async () => {
    const launchWebAuthFlow = vi.fn((_: unknown, callback: (url: string) => void) => {
      callback(
        'https://extension.chromiumapp.org/oauth2?code=oauth-code&state=bridge-state-1234567890',
      );
    });
    vi.stubGlobal('chrome', {
      identity: {
        getRedirectURL: vi.fn(() => 'https://extension.chromiumapp.org/oauth2'),
        launchWebAuthFlow,
      },
      runtime: { lastError: undefined },
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        response({
          authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=bridge-state-1234567890',
          state: 'bridge-state-1234567890',
        }),
      )
      .mockResolvedValueOnce(
        response({
          session: {
            access_token: 'access-token',
            refresh_token: 'refresh-token',
            expires_in: 3600,
          },
          user: { email: 'student@school.example', email_verified: true },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await signIn({ chooseAccount: true });

    expect(result.user.email).toBe('student@school.example');
    expect(launchWebAuthFlow).toHaveBeenCalledWith(
      { url: expect.stringContaining('accounts.google.com'), interactive: true },
      expect.any(Function),
    );
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string)).toEqual(
      expect.objectContaining({
        redirectUri: 'https://extension.chromiumapp.org/oauth2',
        codeChallengeMethod: 'S256',
        prompt: 'select_account',
      }),
    );
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string)).not.toHaveProperty('email');
  });

  it('refuses to open a non-Google authorization page', async () => {
    const launchWebAuthFlow = vi.fn();
    vi.stubGlobal('chrome', {
      identity: {
        getRedirectURL: vi.fn(() => 'https://extension.chromiumapp.org/oauth2'),
        launchWebAuthFlow,
      },
      runtime: { lastError: undefined },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        response({
          authorizationUrl: 'https://accounts.google.com.evil.example/o/oauth2/v2/auth',
          state: 'bridge-state-1234567890',
        }),
      ),
    );

    await expect(signIn()).rejects.toThrow('invalid authorization URL');
    expect(launchWebAuthFlow).not.toHaveBeenCalled();
  });

  it('keeps valid sessions usable beyond the former 24-hour gate', async () => {
    const stored = session({ lastAuthenticatedAt: now - 7 * 24 * 60 * 60 * 1000 });
    await writeSession(stored);
    await expect(getLocallyTrustedSession()).resolves.toEqual(stored);
  });
});

describe('durable refresh-token persistence', () => {
  it('stores only the rotated refresh token durably', async () => {
    const stored = session({ expiresAt: now - 1 });
    await writeSession(stored);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        response({
          session: {
            access_token: 'rotated-access-token',
            refresh_token: 'rotated-refresh-token',
            expires_in: 3600,
          },
          user: { email: stored.user.email, email_verified: true },
        }),
      ),
    );

    const refreshed = await refreshSession(stored);

    expect(refreshed.refreshToken).toBe('rotated-refresh-token');
    expect(await getStoredValue('session', STORAGE_KEYS.authSession)).toEqual(refreshed);
    expect(await getStoredValue('local', STORAGE_KEYS.authRefreshToken)).toMatchObject({
      refreshToken: 'rotated-refresh-token',
    });
    expect(JSON.stringify(await getStoredValue('local', STORAGE_KEYS.authRefreshToken))).not.toContain(
      'rotated-access-token',
    );
  });

  it('restores a legacy full-token record only through a server refresh', async () => {
    const legacy = session({ expiresAt: now - 1 });
    await setStoredValue('local', STORAGE_KEYS.authSession, legacy);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        response({
          session: {
            access_token: 'restored-access-token',
            refresh_token: 'restored-refresh-token',
            expires_in: 3600,
          },
          user: { email: 'student@school.example', email_verified: true },
        }),
      ),
    );

    const restored = await getUsableSession(now);

    expect(restored?.accessToken).toBe('restored-access-token');
    expect(await getStoredValue('local', STORAGE_KEYS.authSession)).toBeUndefined();
    expect(await getStoredValue('local', STORAGE_KEYS.authRefreshToken)).toMatchObject({
      refreshToken: 'restored-refresh-token',
    });
  });

  it('removes a legacy access token before an offline restore retry', async () => {
    const legacy = session({ expiresAt: now - 1 });
    await setStoredValue('local', STORAGE_KEYS.authSession, legacy);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

    await expect(getUsableSession(now)).resolves.toBeNull();
    expect(await getStoredValue('local', STORAGE_KEYS.authSession)).toBeUndefined();
    expect(await getStoredValue('local', STORAGE_KEYS.authRefreshToken)).toMatchObject({
      refreshToken: legacy.refreshToken,
    });
  });

  it('retains credentials on network failure and clears them on definitive expiry', async () => {
    const stored = session({ expiresAt: now - 1 });
    await writeSession(stored);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(getUsableSession(now)).resolves.toBeNull();
    expect(await getStoredValue('local', STORAGE_KEYS.authRefreshToken)).toMatchObject({
      refreshToken: stored.refreshToken,
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({ error: 'invalid_grant' }, 401)));
    await expect(getUsableSession(now)).resolves.toBeNull();
    await expect(readSession()).resolves.toBeNull();
    await expect(getStoredValue('local', STORAGE_KEYS.authRefreshToken)).resolves.toBeUndefined();
  });

  it('preserves the local cache and sends an authenticated sign-out', async () => {
    const stored = session();
    await writeSession(stored);
    await writeScheduleCache(
      createDemoPublishedWeek(getCurrentWeekStart(new Date(now), SCHOOL_TIMEZONE)),
      undefined,
      now,
    );
    const fetchMock = vi.fn().mockResolvedValue(response({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await signOut(stored);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/oauth-bridge/signout'),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: `Bearer ${stored.accessToken}` }),
      }),
    );
    await expect(readSession()).resolves.toBeNull();
    expect(await getStoredValue('local', STORAGE_KEYS.scheduleCache)).toBeDefined();
  });
});
