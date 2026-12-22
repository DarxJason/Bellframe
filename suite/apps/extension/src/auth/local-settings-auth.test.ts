import { DEFAULT_USER_SETTINGS } from '@bellframe/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearFallbackStorage, getStoredValue } from '../storage/chrome-storage';
import { STORAGE_KEYS } from '../storage/keys';
import { readLocalSettings, writeLocalSettings } from '../storage/settings';
import { clearSession, writeSession } from './session-storage';
import { signOut, getUsableSession } from './oauth';
import type { ExtensionSession } from './types';

function session(email: string): ExtensionSession {
  return {
    accessToken: 'access',
    refreshToken: 'refresh',
    expiresAt: Date.now() + 3_600_000,
    tokenType: 'bearer',
    user: { email, emailVerified: true },
    lastAuthenticatedAt: Date.now(),
    isMock: false,
  };
}

describe('device settings across authentication', () => {
  afterEach(() => {
    clearFallbackStorage();
    vi.unstubAllGlobals();
  });

  it('preserves every setting and personal name through login, account switch, logout, and restart', async () => {
    const settings = {
      ...DEFAULT_USER_SETTINGS,
      theme: 'dark',
      showSeconds: false,
      personalPeriodNames: { ...DEFAULT_USER_SETTINGS.personalPeriodNames, '1': 'Physics' },
    };
    await writeLocalSettings(settings);
    const saved = await readLocalSettings();
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"ok":true}'));
    vi.stubGlobal('fetch', fetchMock);
    await writeSession(session('student.a@school.example'));
    expect(await readLocalSettings()).toEqual(saved);
    const second = session('student.b@school.example');
    await writeSession(second);
    expect(await readLocalSettings()).toEqual(saved);
    await signOut(second);
    await clearSession();
    expect(await getUsableSession()).toBeNull();
    expect(await readLocalSettings()).toEqual(saved);
    expect(await getStoredValue('local', STORAGE_KEYS.personalPeriodNamesOwner)).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[1]?.body).not.toContain('Physics');
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/signout');
  });

  it('preserves settings when the server expires the authentication session', async () => {
    const saved = await writeLocalSettings({
      ...DEFAULT_USER_SETTINGS,
      personalPeriodNames: { ...DEFAULT_USER_SETTINGS.personalPeriodNames, '2': 'Chemistry' },
    });
    await writeSession({ ...session('student@school.example'), expiresAt: Date.now() - 1 });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{"error":"invalid_grant"}', { status: 401 })),
    );
    expect(await getUsableSession()).toBeNull();
    expect(await readLocalSettings()).toEqual(saved);
  });
});
