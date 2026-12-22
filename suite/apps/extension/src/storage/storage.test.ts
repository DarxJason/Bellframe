import { DEFAULT_USER_SETTINGS, createDemoPublishedWeek, createScheduleCache } from '@bellframe/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearFallbackStorage,
  getStoredValue,
  removeStoredValues,
  setStoredValue,
} from './chrome-storage';
import { STORAGE_KEYS } from './keys';
import { writeSession } from '../auth/session-storage';
import type { ExtensionSession } from '../auth/types';
import {
  clearScheduleCache,
  readScheduleCache,
  subscribeToScheduleCache,
  writeScheduleCache,
} from './schedule-cache';
import {
  clearAccountPersonalPeriodNames,
  readSettings,
  readSettingsForAccount,
  resetSettings,
  writePersonalPeriodNamesForAccount,
  writeSettings,
  writeSettingsForAccount,
} from './settings';

describe('extension storage adapters', () => {
  beforeEach(() => clearFallbackStorage());
  afterEach(() => vi.unstubAllGlobals());

  const accountSession = (email: string): ExtensionSession => ({
    accessToken: `access-${email}`,
    refreshToken: `refresh-${email}`,
    expiresAt: Date.now() + 60_000,
    tokenType: 'bearer',
    user: { email, emailVerified: true },
    lastAuthenticatedAt: Date.now(),
    isMock: false,
  });

  it('migrates legacy sync settings into local storage and resets them', async () => {
    await setStoredValue('sync', STORAGE_KEYS.settings, {
      theme: 'dark',
      timeFormat: '24h',
      showSeconds: false,
      defaultTab: 'tools',
    });
    const migrated = await readSettings();
    expect(migrated).toMatchObject({
      schemaVersion: 6,
      theme: 'dark',
      visualStyle: 'neo',
      timeFormat: '24h',
      defaultTab: 'widgets',
      personalPeriodNames: DEFAULT_USER_SETTINGS.personalPeriodNames,
    });

    const saved = await writeSettings({
      ...migrated,
      showSeconds: true,
      personalPeriodNames: {
        ...migrated.personalPeriodNames,
        '1': '  Biology  ',
      },
    });
    expect(saved.personalPeriodNames['1']).toBe('Biology');
    expect((await readSettings()).personalPeriodNames).toEqual(
      DEFAULT_USER_SETTINGS.personalPeriodNames,
    );
    expect(await getStoredValue('local', STORAGE_KEYS.settings)).toBeDefined();

    expect(await resetSettings()).toEqual(DEFAULT_USER_SETTINGS);
  });

  it('keeps names for the same account and clears them before a different account is ready', async () => {
    await writeSession(accountSession('student.a@school.example'));
    const names = {
      ...DEFAULT_USER_SETTINGS.personalPeriodNames,
      '4': 'Physics',
    };
    await writePersonalPeriodNamesForAccount(
      DEFAULT_USER_SETTINGS,
      names,
      ' Student.A@School.example ',
    );

    const sameAccount = await readSettingsForAccount('student.a@school.example');
    expect(sameAccount.personalPeriodNames['4']).toBe('Physics');

    await writeSession(accountSession('student.b@school.example'));
    const changedAccount = await readSettingsForAccount('student.b@school.example');
    expect(changedAccount.personalPeriodNames).toEqual(DEFAULT_USER_SETTINGS.personalPeriodNames);
    expect(await getStoredValue('local', STORAGE_KEYS.personalPeriodNamesOwner)).toBe(
      'student.b@school.example',
    );
  });

  it("never combines one owner marker with another account's legacy labels", async () => {
    await setStoredValue(
      'local',
      STORAGE_KEYS.personalPeriodNamesOwner,
      'student.a@school.example',
    );
    await setStoredValue(
      'session',
      STORAGE_KEYS.personalPeriodNamesOwner,
      'student.b@school.example',
    );
    await setStoredValue('session', STORAGE_KEYS.personalPeriodNames, {
      ...DEFAULT_USER_SETTINGS.personalPeriodNames,
      '2': 'Account B class',
    });

    const snapshot = await readSettings();
    expect(snapshot.personalPeriodNames).toEqual(DEFAULT_USER_SETTINGS.personalPeriodNames);
    expect(await getStoredValue('local', STORAGE_KEYS.personalPeriodNamesOwner)).toBe(
      'student.a@school.example',
    );
  });

  it('clears account-linked names and the owner marker for sign-out', async () => {
    await writeSession(accountSession('student@school.example'));
    await writePersonalPeriodNamesForAccount(
      DEFAULT_USER_SETTINGS,
      { ...DEFAULT_USER_SETTINGS.personalPeriodNames, '5': 'Chemistry' },
      'student@school.example',
    );

    const cleared = await clearAccountPersonalPeriodNames();
    expect(cleared.personalPeriodNames).toEqual(DEFAULT_USER_SETTINGS.personalPeriodNames);
    expect(await getStoredValue('local', STORAGE_KEYS.personalPeriodNamesOwner)).toBeUndefined();
  });

  it('clears account snapshots but preserves device-local names on account switching', async () => {
    await writeSession(accountSession('student.a@school.example'));
    const week = createDemoPublishedWeek('2026-08-17');
    await writeScheduleCache(week, '"account-a"', 1234, { updateStartup: false });
    await setStoredValue('local', STORAGE_KEYS.popupStartup, {
      accountEmail: 'student.a@school.example',
    });
    await setStoredValue('local', STORAGE_KEYS.personalPeriodNames, {
      ...DEFAULT_USER_SETTINGS.personalPeriodNames,
      '1': 'Account A class',
    });
    await setStoredValue(
      'local',
      STORAGE_KEYS.personalPeriodNamesOwner,
      'student.a@school.example',
    );

    await writeSession(accountSession('student.b@school.example'));

    expect(await getStoredValue('local', STORAGE_KEYS.scheduleCache)).toBeUndefined();
    expect(await getStoredValue('local', STORAGE_KEYS.popupStartup)).toBeUndefined();
    expect(await getStoredValue('local', STORAGE_KEYS.personalPeriodNames)).toMatchObject({
      '1': 'Account A class',
    });
    expect(await getStoredValue('local', STORAGE_KEYS.personalPeriodNamesOwner)).toBe(
      'student.a@school.example',
    );
  });

  it('keeps personal names and their owner in durable local storage', async () => {
    const syncSet = vi.fn().mockResolvedValue(undefined);
    const syncRemove = vi.fn().mockResolvedValue(undefined);
    const localSet = vi.fn().mockResolvedValue(undefined);
    const localRemove = vi.fn().mockResolvedValue(undefined);
    const authSession = accountSession('student@school.example');
    vi.stubGlobal('chrome', {
      storage: {
        sync: { set: syncSet, remove: syncRemove },
        local: { set: localSet, remove: localRemove, get: vi.fn().mockResolvedValue({}) },
        session: {
          get: vi.fn().mockResolvedValue({ [STORAGE_KEYS.authSession]: authSession }),
          remove: vi.fn().mockResolvedValue(undefined),
        },
      },
    });
    const names = {
      ...DEFAULT_USER_SETTINGS.personalPeriodNames,
      '7': 'Computer Science',
    };

    await writePersonalPeriodNamesForAccount(
      DEFAULT_USER_SETTINGS,
      names,
      'student@school.example',
    );

    expect(syncSet).not.toHaveBeenCalled();
    expect(localSet).toHaveBeenCalledOnce();
    expect(localSet.mock.calls[0]?.[0]).toMatchObject({
      [STORAGE_KEYS.settings]: {
        personalPeriodNames: DEFAULT_USER_SETTINGS.personalPeriodNames,
      },
      [STORAGE_KEYS.personalPeriodNames]: names,
      [STORAGE_KEYS.personalPeriodNamesOwner]: 'student@school.example',
    });
  });

  it('persists personalization fields and removes the local background on reset', async () => {
    await setStoredValue('local', STORAGE_KEYS.popupBackgroundImage, { stale: true });
    const saved = await writeSettings({
      ...DEFAULT_USER_SETTINGS,
      theme: 'dark',
      accentColor: '#FF2D55',
      backgroundColor: '#071A39',
      backgroundImageEnabled: true,
    });

    expect(await readSettings()).toEqual(saved);
    await resetSettings();
    expect(await getStoredValue('local', STORAGE_KEYS.popupBackgroundImage)).toBeUndefined();
  });

  it('restores every preference after the ephemeral Chrome session is gone', async () => {
    const accountEmail = 'restart.test@school.example';
    await writeSession(accountSession(accountEmail));
    const durableSettings = {
      ...DEFAULT_USER_SETTINGS,
      theme: 'dark',
      visualStyle: 'basic' as const,
      timeFormat: '24h' as const,
      showSeconds: false,
      reducedMotion: true,
      defaultTab: 'personalization' as const,
      focusMode: true,
      autoRefresh: false,
      accentColor: '#FF2D55',
      backgroundColor: '#071A39',
      backgroundImageEnabled: true,
      notifications: {
        enabled: true,
        beforeBlockEndMinutes: 3,
        passingPeriod: true,
        upcomingBlockMinutes: 4,
      },
      personalPeriodNames: {
        '1': 'Biology',
        '2': 'Chemistry',
        '3': 'History',
        '4': 'Physics',
        '5': 'English',
        '6': 'Robotics',
        '7': 'Computer Science',
      },
    };
    await writeSettingsForAccount(durableSettings, accountEmail);

    // chrome.storage.session is cleared when Chrome exits; local settings are not.
    await removeStoredValues('session', [STORAGE_KEYS.authSession]);

    await expect(readSettingsForAccount(accountEmail)).resolves.toEqual(durableSettings);
    expect(await getStoredValue('local', STORAGE_KEYS.settings)).toMatchObject({
      theme: 'dark',
      visualStyle: 'basic',
      notifications: durableSettings.notifications,
    });
    expect(await getStoredValue('local', STORAGE_KEYS.personalPeriodNames)).toEqual(
      durableSettings.personalPeriodNames,
    );
  });

  it('persists preferences for the temporary public schedule session when explicitly enabled', async () => {
    const publicSettings = {
      ...DEFAULT_USER_SETTINGS,
      theme: 'dark',
      visualStyle: 'basic' as const,
      timeFormat: '24h' as const,
      showSeconds: false,
      reducedMotion: true,
      defaultTab: 'personalization' as const,
      focusMode: true,
      autoRefresh: false,
      accentColor: '#FF2D55',
      backgroundColor: '#071A39',
      backgroundImageEnabled: true,
      personalPeriodNames: {
        ...DEFAULT_USER_SETTINGS.personalPeriodNames,
        '2': 'Chemistry',
      },
    };

    await writeSettingsForAccount(publicSettings, 'public@school.example', {
      allowUnauthenticated: true,
    });

    await expect(readSettingsForAccount('public@school.example')).resolves.toEqual(publicSettings);
    expect(await getStoredValue('local', STORAGE_KEYS.settings)).toMatchObject({
      theme: 'dark',
      visualStyle: 'basic',
      timeFormat: '24h',
      showSeconds: false,
      reducedMotion: true,
      defaultTab: 'personalization',
      focusMode: true,
      autoRefresh: false,
      accentColor: '#FF2D55',
      backgroundColor: '#071A39',
      backgroundImageEnabled: true,
    });
    expect(await getStoredValue('local', STORAGE_KEYS.personalPeriodNames)).toEqual(
      publicSettings.personalPeriodNames,
    );
    expect(await getStoredValue('local', STORAGE_KEYS.personalPeriodNamesOwner)).toBe(
      'public@school.example',
    );
  });

  it('does not write account settings without a matching authenticated session by default', async () => {
    await writeSettingsForAccount(
      { ...DEFAULT_USER_SETTINGS, theme: 'dark' },
      'student@school.example',
    );

    expect(await getStoredValue('local', STORAGE_KEYS.settings)).toBeUndefined();
    expect(await getStoredValue('local', STORAGE_KEYS.personalPeriodNamesOwner)).toBeUndefined();
  });

  it('rejects malformed cache and preserves a validated week with ETag', async () => {
    await setStoredValue('local', STORAGE_KEYS.scheduleCache, { data: 'legacy-week' });
    await setStoredValue('session', STORAGE_KEYS.scheduleCache, { data: 'not-a-week' });
    expect(await readScheduleCache()).toBeNull();
    expect(await getStoredValue('local', STORAGE_KEYS.scheduleCache)).toBeUndefined();

    const week = createDemoPublishedWeek('2026-08-17');
    await writeScheduleCache(week, '"week-v1"', 1234);
    const cache = await readScheduleCache();
    expect(cache?.data.version).toBe(week.version);
    expect(cache?.etag).toBe('"week-v1"');
    expect(cache?.validatedAtMs).toBe(1234);
    expect(await getStoredValue('local', STORAGE_KEYS.scheduleCache)).toBeDefined();
  });

  it('migrates a legacy session cache only when its startup owner matches', async () => {
    const week = createDemoPublishedWeek('2026-08-17');
    const cache = createScheduleCache(week, 1234);
    await setStoredValue('session', STORAGE_KEYS.scheduleCache, cache);
    await setStoredValue('session', STORAGE_KEYS.popupStartup, {
      accountEmail: 'student@school.example',
    });
    await writeSession(accountSession('student@school.example'));

    const migrated = await readScheduleCache({ migrateLegacy: true });
    expect(migrated?.data.version).toBe(cache.data.version);
    expect(await getStoredValue('local', STORAGE_KEYS.scheduleCacheOwner)).toBe(
      'student@school.example',
    );
    expect(await getStoredValue('session', STORAGE_KEYS.scheduleCache)).toBeUndefined();

    await clearScheduleCache();
    await setStoredValue('session', STORAGE_KEYS.scheduleCache, migrated);
    await setStoredValue('session', STORAGE_KEYS.popupStartup, {
      accountEmail: 'another@school.example',
    });
    expect(await readScheduleCache({ migrateLegacy: true })).toBeNull();
    expect(await getStoredValue('session', STORAGE_KEYS.scheduleCache)).toBeUndefined();
  });

  it('subscribes to valid local cache changes and removes its listener', async () => {
    let storageListener:
      | ((
          changes: Record<string, chrome.storage.StorageChange>,
          areaName: chrome.storage.AreaName,
        ) => void)
      | undefined;
    const addListener = vi.fn((listener: typeof storageListener) => {
      storageListener = listener;
    });
    const removeListener = vi.fn();
    vi.stubGlobal('chrome', {
      storage: { onChanged: { addListener, removeListener } },
    });

    const onCache = vi.fn();
    const unsubscribe = subscribeToScheduleCache(onCache);
    const week = createDemoPublishedWeek('2026-08-17');
    const cache = await writeScheduleCache(week, '"week-v2"', 5678);

    storageListener?.(
      { [STORAGE_KEYS.scheduleCache]: { newValue: { data: 'not-a-week' } } },
      'local',
    );
    storageListener?.({ [STORAGE_KEYS.scheduleCache]: { newValue: cache } }, 'sync');
    expect(onCache).not.toHaveBeenCalled();

    storageListener?.({ [STORAGE_KEYS.scheduleCache]: { newValue: cache } }, 'local');
    expect(onCache).toHaveBeenCalledOnce();
    expect(onCache).toHaveBeenCalledWith(cache);

    unsubscribe();
    expect(removeListener).toHaveBeenCalledWith(storageListener);
  });
});
