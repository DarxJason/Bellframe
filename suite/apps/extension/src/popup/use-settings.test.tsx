import { DEFAULT_USER_SETTINGS } from '@bellframe/core';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearFallbackStorage,
  getStoredValue,
  removeStoredValues,
} from '../storage/chrome-storage';
import { STORAGE_KEYS } from '../storage/keys';
import { writeLocalSettings } from '../storage/settings';
import * as settingsPersistence from '../storage/settings-persistence';
import { useSettings } from './use-settings';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe('useSettings local profile', () => {
  beforeEach(() => {
    clearFallbackStorage();
    vi.restoreAllMocks();
  });

  it('restores personalization without an account or active session', async () => {
    await writeLocalSettings({
      ...DEFAULT_USER_SETTINGS,
      visualStyle: 'basic',
      theme: 'dark',
      personalPeriodNames: {
        ...DEFAULT_USER_SETTINGS.personalPeriodNames,
        '6': 'Robotics',
      },
    });

    const { result } = renderHook(() => useSettings());
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(result.current.settings.visualStyle).toBe('basic');
    expect(result.current.settings.theme).toBe('dark');
    expect(result.current.settings.personalPeriodNames['6']).toBe('Robotics');
  });

  it('persists every personalization update without an owner marker', async () => {
    const { result } = renderHook(() => useSettings(DEFAULT_USER_SETTINGS));
    const next = {
      ...DEFAULT_USER_SETTINGS,
      visualStyle: 'basic' as const,
      theme: 'dark',
      accentColor: '#FF2D55',
      backgroundColor: '#071A39',
      showSeconds: false,
      personalPeriodNames: {
        ...DEFAULT_USER_SETTINGS.personalPeriodNames,
        '6': 'Robotics',
      },
    };

    act(() => result.current.update(next));

    await waitFor(async () => {
      expect(await getStoredValue('local', STORAGE_KEYS.settings)).toMatchObject({
        visualStyle: 'basic',
        theme: 'dark',
        accentColor: '#FF2D55',
        backgroundColor: '#071A39',
        showSeconds: false,
      });
      expect(await getStoredValue('local', STORAGE_KEYS.personalPeriodNames)).toEqual(
        next.personalPeriodNames,
      );
      expect(await getStoredValue('local', STORAGE_KEYS.personalPeriodNamesOwner)).toBeUndefined();
    });
  });

  it('restores a changed theme after popup closure and session loss', async () => {
    const firstPopup = renderHook(() => useSettings(DEFAULT_USER_SETTINGS));
    const customized = {
      ...DEFAULT_USER_SETTINGS,
      visualStyle: 'basic' as const,
      theme: 'dark',
      accentColor: '#FF2D55',
      backgroundColor: '#071A39',
    };

    act(() => firstPopup.result.current.update(customized));
    await waitFor(async () => {
      expect(await getStoredValue('local', STORAGE_KEYS.settings)).toMatchObject(customized);
    });
    firstPopup.unmount();

    // A Chrome restart clears session storage but preserves chrome.storage.local.
    await removeStoredValues('session', [STORAGE_KEYS.authSession]);
    const reopenedPopup = renderHook(() => useSettings());
    await waitFor(() => expect(reopenedPopup.result.current.ready).toBe(true));

    expect(reopenedPopup.result.current.settings).toMatchObject(customized);
    expect(await getStoredValue('local', STORAGE_KEYS.personalPeriodNamesOwner)).toBeUndefined();
  });

  it('keeps the newest write status when older persistence finishes last', async () => {
    const first = deferred<typeof DEFAULT_USER_SETTINGS>();
    const second = deferred<typeof DEFAULT_USER_SETTINGS>();
    vi.spyOn(settingsPersistence, 'persistLocalSettings')
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);
    const { result } = renderHook(() => useSettings(DEFAULT_USER_SETTINGS));

    act(() => result.current.update({ ...DEFAULT_USER_SETTINGS, theme: 'dark' }));
    act(() => result.current.update({ ...DEFAULT_USER_SETTINGS, theme: 'nord' }));
    expect(result.current.persistenceStatus).toBe('saving');

    await act(async () => {
      first.resolve({ ...DEFAULT_USER_SETTINGS, theme: 'dark' });
      await first.promise;
    });
    expect(result.current.persistenceStatus).toBe('saving');

    await act(async () => {
      second.resolve({ ...DEFAULT_USER_SETTINGS, theme: 'nord' });
      await second.promise;
    });
    expect(result.current.persistenceStatus).toBe('saved');
    expect(result.current.settings.theme).toBe('nord');
  });

  it('surfaces persistence failures without reverting the optimistic setting', async () => {
    const failed = deferred<typeof DEFAULT_USER_SETTINGS>();
    vi.spyOn(settingsPersistence, 'persistLocalSettings').mockImplementationOnce(
      () => failed.promise,
    );
    const { result } = renderHook(() => useSettings(DEFAULT_USER_SETTINGS));

    act(() => result.current.update({ ...DEFAULT_USER_SETTINGS, theme: 'dark' }));
    expect(result.current.persistenceStatus).toBe('saving');
    await act(async () => {
      failed.reject(new Error('storage unavailable'));
      await failed.promise.catch(() => undefined);
    });

    expect(result.current.persistenceStatus).toBe('error');
    expect(result.current.settings.theme).toBe('dark');
  });
});
