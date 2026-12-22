import { type ScheduleCache, type UserSettings } from '@bellframe/core';

import { matchingCurrentWeekCache } from '../api/schedule-state';
import { createPublicSession } from '../auth/public-session';
import type { AuthStatus } from '../auth/types';
import { getStoredValues } from '../storage/chrome-storage';
import { STORAGE_KEYS } from '../storage/keys';
import { parseOwnedScheduleCache } from '../storage/schedule-cache';
import { parseLocalSettingsValues } from '../storage/settings';
import { parsePopupStartupRecord } from './instant-model';
import { markPopupPerformance } from './performance';

export type LocalPopupBootstrap = {
  status: AuthStatus;
  settings: UserSettings;
  scheduleCache: ScheduleCache | null;
  maintenance?: {
    settings: boolean;
    schedule: boolean;
    startup: boolean;
  };
};

export async function loadLocalPopupBootstrap(now = new Date()): Promise<LocalPopupBootstrap> {
  const sessionPromise = import('../auth/oauth').then(({ getUsableSession }) =>
    getUsableSession(now.getTime()),
  );
  markPopupPerformance('bellframe:local-session-ready');
  const values: Record<string, unknown> = await getStoredValues('local', [
    STORAGE_KEYS.settings,
    STORAGE_KEYS.personalPeriodNames,
    STORAGE_KEYS.personalPeriodNamesOwner,
    STORAGE_KEYS.scheduleCache,
    STORAGE_KEYS.scheduleCacheOwner,
    STORAGE_KEYS.popupStartup,
  ]).catch(() => ({}));
  const settings = parseLocalSettingsValues(values);
  const storedCache = parseOwnedScheduleCache(values, createPublicSession().user.email);
  markPopupPerformance('bellframe:schedule-cache-ready');
  markPopupPerformance('bellframe:settings-ready');
  const scheduleCache = matchingCurrentWeekCache(storedCache, now);
  const session = await sessionPromise.catch(() => null);

  return {
    status: session ? { state: 'authenticated', session } : { state: 'signed-out' },
    settings,
    scheduleCache,
    maintenance: {
      settings:
        values[STORAGE_KEYS.settings] === undefined ||
        values[STORAGE_KEYS.personalPeriodNames] === undefined ||
        values[STORAGE_KEYS.personalPeriodNamesOwner] !== undefined,
      schedule: values[STORAGE_KEYS.scheduleCache] !== undefined && storedCache === null,
      startup:
        values[STORAGE_KEYS.popupStartup] !== undefined &&
        parsePopupStartupRecord(values[STORAGE_KEYS.popupStartup]) === null,
    },
  };
}
