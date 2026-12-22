import {
  createScheduleCache,
  parseScheduleCache,
  type PublishedWeek,
  type ScheduleCache,
} from '@bellframe/core';

import {
  getStoredValues,
  removeStoredValue,
  removeStoredValues,
  setStoredValues,
} from './chrome-storage';
import { STORAGE_KEYS } from './keys';
import { updatePopupStartupSchedule } from '../popup/startup-record';
import { readSession } from '../auth/session-storage';

type ScheduleCacheOptions = {
  migrateLegacy?: boolean;
  accountEmail?: string;
  public?: boolean;
};

function normalizeAccountEmail(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : null;
}

function startupAccountEmail(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || !('accountEmail' in value)) return null;
  return normalizeAccountEmail((value as { accountEmail?: unknown }).accountEmail);
}

async function resolvedAccountEmail(explicit?: string): Promise<string | null> {
  const session = await readSession();
  return normalizeAccountEmail(session?.user.email) ?? normalizeAccountEmail(explicit);
}

async function clearStoredCache(area: 'local' | 'session'): Promise<void> {
  await removeStoredValues(area, [STORAGE_KEYS.scheduleCache, STORAGE_KEYS.scheduleCacheOwner]);
}

export async function readScheduleCache(
  options: ScheduleCacheOptions = {},
): Promise<ScheduleCache | null> {
  const activeSession = options.public ? null : await readSession();
  const activeAccount = normalizeAccountEmail(activeSession?.user.email);
  const accountEmail =
    activeAccount ?? normalizeAccountEmail(options.accountEmail);
  const storedValues = await getStoredValues('local', [
    STORAGE_KEYS.scheduleCache,
    STORAGE_KEYS.scheduleCacheOwner,
    STORAGE_KEYS.popupStartup,
  ]);
  const parsed = parseScheduleCache(storedValues[STORAGE_KEYS.scheduleCache]);
  const owner = normalizeAccountEmail(storedValues[STORAGE_KEYS.scheduleCacheOwner]);
  if (parsed) {
    // A durable cache written by the current extension is account-bound. Do
    // not render it until the server-validated session identifies that owner.
    if (owner && (!accountEmail || owner !== accountEmail)) {
      await clearStoredCache('local');
      return null;
    }
    if (accountEmail && !owner) {
      // Unowned local caches predate this migration and cannot be safely
      // attributed to the restored Google account.
      await clearStoredCache('local');
      return null;
    }
    return parsed;
  }

  if (storedValues[STORAGE_KEYS.scheduleCache] !== undefined) {
    await clearStoredCache('local');
  }

  // The previous release kept this cache in session storage. Migrate it only
  // when the active server-backed account is known. An owner marker or startup
  // record must match when present; an unmarked cache is accepted only while
  // the old active session is still present. Otherwise discard it rather than
  // exposing another account's saved schedule after a restart.
  const legacyValues = await getStoredValues('session', [
    STORAGE_KEYS.scheduleCache,
    STORAGE_KEYS.scheduleCacheOwner,
    STORAGE_KEYS.popupStartup,
  ]);
  const legacy = parseScheduleCache(legacyValues[STORAGE_KEYS.scheduleCache]);
  if (legacy) {
    const legacyOwner =
      normalizeAccountEmail(legacyValues[STORAGE_KEYS.scheduleCacheOwner]) ??
      startupAccountEmail(legacyValues[STORAGE_KEYS.popupStartup]) ??
      startupAccountEmail(storedValues[STORAGE_KEYS.popupStartup]);
    const migrateLegacy = options.migrateLegacy ?? Boolean(accountEmail);
    const legacyBelongsToActiveSession =
      !legacyOwner &&
      Boolean(activeSession) &&
      normalizeAccountEmail(activeSession?.user.email) === accountEmail;
    const activeSessionMatches =
      Boolean(activeSession) && normalizeAccountEmail(activeSession?.user.email) === accountEmail;
    if (
      migrateLegacy &&
      accountEmail &&
      activeSessionMatches &&
      (legacyOwner === accountEmail || legacyBelongsToActiveSession)
    ) {
      await Promise.all([
        setStoredValues('local', {
          [STORAGE_KEYS.scheduleCache]: legacy,
          [STORAGE_KEYS.scheduleCacheOwner]: accountEmail,
        }),
        clearStoredCache('session'),
      ]);
      return legacy;
    }
    await clearStoredCache('session');
    return null;
  }

  if (
    legacyValues[STORAGE_KEYS.scheduleCache] !== undefined ||
    legacyValues[STORAGE_KEYS.scheduleCacheOwner] !== undefined
  ) {
    await clearStoredCache('session');
  }
  return null;
}

export function parseOwnedScheduleCache(
  values: Record<string, unknown>,
  accountEmail: string,
): ScheduleCache | null {
  const cache = parseScheduleCache(values[STORAGE_KEYS.scheduleCache]);
  const owner = normalizeAccountEmail(values[STORAGE_KEYS.scheduleCacheOwner]);
  return cache && owner === normalizeAccountEmail(accountEmail) ? cache : null;
}

export async function writeScheduleCache(
  data: PublishedWeek,
  etag?: string,
  fetchedAt = Date.now(),
  options: { updateStartup?: boolean; accountEmail?: string } = {},
): Promise<ScheduleCache> {
  const cache = createScheduleCache(data, fetchedAt, etag);
  const accountEmail =
    normalizeAccountEmail(options.accountEmail) ?? (await resolvedAccountEmail());
  await Promise.all([
    setStoredValues('local', {
      [STORAGE_KEYS.scheduleCache]: cache,
      ...(accountEmail ? { [STORAGE_KEYS.scheduleCacheOwner]: accountEmail } : {}),
    }),
    ...(accountEmail
      ? []
      : [removeStoredValue('local', STORAGE_KEYS.scheduleCacheOwner)]),
    clearStoredCache('session'),
  ]);
  if (options.updateStartup !== false) {
    await updatePopupStartupSchedule(cache.data, cache.validatedAtMs);
  }
  return cache;
}

export async function clearScheduleCache(): Promise<void> {
  await Promise.all([clearStoredCache('local'), clearStoredCache('session')]);
}

export function subscribeToScheduleCache(onCache: (cache: ScheduleCache) => void): () => void {
  const storageChanges = globalThis.chrome?.storage?.onChanged;
  if (!storageChanges) return () => undefined;

  const handleChange = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: chrome.storage.AreaName,
  ) => {
    if (areaName !== 'local') return;

    const cache = parseScheduleCache(changes[STORAGE_KEYS.scheduleCache]?.newValue);
    if (cache) onCache(cache);
  };

  storageChanges.addListener(handleChange);
  return () => storageChanges.removeListener(handleChange);
}
