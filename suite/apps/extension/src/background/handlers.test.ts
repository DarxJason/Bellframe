import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { ALARM_NAMES, STORAGE_KEYS } from '../storage/keys';
import { handleStartup, openWelcomeOnInstall, signOutOnMajorUpdate } from './handlers';

describe('extension worker startup', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('registers listeners with a fully static MV3 worker module graph', () => {
    const entrySource = readFileSync(resolve(process.cwd(), 'src/background/index.ts'), 'utf8');
    const handlersSource = readFileSync(
      resolve(process.cwd(), 'src/background/handlers.ts'),
      'utf8',
    );
    expect(entrySource).toContain('chrome.runtime.onInstalled.addListener');
    expect(entrySource).toContain('chrome.runtime.onStartup.addListener');
    expect(entrySource).toContain("from './handlers'");
    expect(entrySource).not.toContain('import(');
    expect(handlersSource).not.toContain('import(');
    expect(entrySource).not.toContain("from '@bellframe/core'");
    expect(entrySource).not.toContain("from '../api/schedule-sync'");
    expect(entrySource).not.toContain("from '../auth/oauth'");
  });

  it('keeps correctly configured alarms without clearing or recreating them', async () => {
    const getStorage = vi.fn((key: string | string[]) =>
      Promise.resolve(
        Object.fromEntries(
          (Array.isArray(key) ? key : [key]).map((storageKey) => [
            storageKey,
            storageKey === STORAGE_KEYS.settings ? { autoRefresh: true } : undefined,
          ]),
        ),
      ),
    );
    const getAlarm = vi.fn((name: string) =>
      Promise.resolve(
        name === ALARM_NAMES.scheduleSync
          ? { name, scheduledTime: Date.now() + 60_000, periodInMinutes: 30 }
          : undefined,
      ),
    );
    const create = vi.fn(() => Promise.resolve());
    const clear = vi.fn(() => Promise.resolve(true));
    vi.stubGlobal('chrome', {
      storage: { local: { get: getStorage } },
      alarms: { get: getAlarm, create, clear },
    });

    await handleStartup();

    expect(getAlarm).toHaveBeenCalledWith(ALARM_NAMES.scheduleSync);
    expect(getAlarm).toHaveBeenCalledWith(ALARM_NAMES.focusPhase);
    expect(create).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
  });

  it('opens the pin-it welcome page on fresh install only', async () => {
    const create = vi.fn(() => Promise.resolve({}));
    vi.stubGlobal('chrome', {
      tabs: { create },
      runtime: { getURL: (path: string) => `chrome-extension://id/${path}` },
    });
    await openWelcomeOnInstall('update');
    await openWelcomeOnInstall('chrome_update');
    expect(create).not.toHaveBeenCalled();
    await openWelcomeOnInstall('install');
    expect(create).toHaveBeenCalledWith({ url: 'chrome-extension://id/welcome.html' });
  });

  it('signs everyone out once on the update to 6.0', async () => {
    const remove = vi.fn(() => Promise.resolve());
    vi.stubGlobal('chrome', {
      runtime: { getManifest: () => ({ version: '6.0' }) },
      storage: { local: { remove }, session: { remove } },
    });
    await signOutOnMajorUpdate('install', undefined);
    await signOutOnMajorUpdate('update', '6.0');
    await signOutOnMajorUpdate('update', '6.0.1');
    expect(remove).not.toHaveBeenCalled();
    await signOutOnMajorUpdate('update', '5.5.13');
    expect(remove).toHaveBeenCalledWith(expect.arrayContaining([STORAGE_KEYS.authRefreshToken]));
  });
});
