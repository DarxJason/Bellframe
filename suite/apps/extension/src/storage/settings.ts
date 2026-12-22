import {
  DEFAULT_USER_SETTINGS,
  EMPTY_PERSONAL_PERIOD_NAMES,
  PersonalPeriodNamesSchema,
  UserSettingsSchema,
  migrateUserSettings,
  type PersonalPeriodNames,
  type UserSettings,
} from '@bellframe/core';

import {
  getStoredValues,
  removeStoredValues,
  setStoredValue,
  setStoredValues,
} from './chrome-storage';
import { STORAGE_KEYS } from './keys';
import { withAuthSessionLock } from '../auth/auth-lock';
import { readSession } from '../auth/session-storage';

function withoutPersonalPeriodNames(settings: UserSettings): UserSettings {
  return UserSettingsSchema.parse({
    ...settings,
    personalPeriodNames: { ...EMPTY_PERSONAL_PERIOD_NAMES },
  });
}

export type StoredSettingsSnapshot = {
  settings: UserSettings;
  owner: string | null;
};

/**
 * Legacy account-scoped write options retained for migration compatibility.
 * The active extension uses the account-free local profile helpers below.
 */
export type SettingsWriteOptions = {
  allowUnauthenticated?: boolean;
};

function normalizeStoredOwner(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const normalized = normalizeSettingsAccountEmail(value);
  return normalized || null;
}

function validNames(value: unknown): PersonalPeriodNames | null {
  const parsed = PersonalPeriodNamesSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parseLocalSettingsValues(values: Record<string, unknown>): UserSettings {
  const migrated = migrateUserSettings(values[STORAGE_KEYS.settings]);
  const names =
    validNames(values[STORAGE_KEYS.personalPeriodNames]) ??
    validNames(migrated.personalPeriodNames) ??
    { ...EMPTY_PERSONAL_PERIOD_NAMES };
  return UserSettingsSchema.parse({ ...migrated, personalPeriodNames: names });
}

/**
 * Reads the durable local settings and synchronously migrates the old sync and
 * session records. Legacy labels are adopted only when their old owner marker
 * is present; an unowned label set is discarded instead of being shown to a
 * newly restored account.
 */
export async function readSettingsSnapshot(): Promise<StoredSettingsSnapshot> {
  const values = await getStoredValues('local', [
    STORAGE_KEYS.settings,
    STORAGE_KEYS.personalPeriodNames,
    STORAGE_KEYS.personalPeriodNamesOwner,
  ]);
  const legacySync = await getStoredValues('sync', [
    STORAGE_KEYS.settings,
    STORAGE_KEYS.personalPeriodNames,
    STORAGE_KEYS.personalPeriodNamesOwner,
  ]);
  const legacySession = await getStoredValues('session', [
    STORAGE_KEYS.personalPeriodNames,
    STORAGE_KEYS.personalPeriodNamesOwner,
  ]);

  const canonicalRaw = values[STORAGE_KEYS.settings] ?? legacySync[STORAGE_KEYS.settings];
  const migrated = migrateUserSettings(canonicalRaw);
  const durable = withoutPersonalPeriodNames(migrated);

  const localOwner = normalizeStoredOwner(values[STORAGE_KEYS.personalPeriodNamesOwner]);
  const syncOwner = normalizeStoredOwner(legacySync[STORAGE_KEYS.personalPeriodNamesOwner]);
  const sessionOwner = normalizeStoredOwner(legacySession[STORAGE_KEYS.personalPeriodNamesOwner]);
  const owner = localOwner ?? sessionOwner ?? syncOwner;
  const names =
    (localOwner ? validNames(values[STORAGE_KEYS.personalPeriodNames]) : null) ??
    (!localOwner && sessionOwner
      ? validNames(legacySession[STORAGE_KEYS.personalPeriodNames])
      : null) ??
    (!localOwner && !sessionOwner && syncOwner
      ? validNames(legacySync[STORAGE_KEYS.personalPeriodNames])
      : null) ??
    (!localOwner && !sessionOwner && syncOwner
      ? validNames(migrated.personalPeriodNames)
      : null);
  const resolvedNames = names ?? { ...EMPTY_PERSONAL_PERIOD_NAMES };

  await setStoredValues('local', {
    [STORAGE_KEYS.settings]: durable,
    [STORAGE_KEYS.personalPeriodNames]: resolvedNames,
    ...(owner ? { [STORAGE_KEYS.personalPeriodNamesOwner]: owner } : {}),
  });
  if (!owner) {
    await removeStoredValues('local', [STORAGE_KEYS.personalPeriodNamesOwner]);
  }
  // Do not let stale sync/session values override the canonical local copy on
  // a later startup. Historical migrations remain in Supabase for auditability.
  await Promise.all([
    removeStoredValues('sync', [
      STORAGE_KEYS.settings,
      STORAGE_KEYS.personalPeriodNames,
      STORAGE_KEYS.personalPeriodNamesOwner,
    ]),
    removeStoredValues('session', [
      STORAGE_KEYS.personalPeriodNames,
      STORAGE_KEYS.personalPeriodNamesOwner,
    ]),
  ]);

  return {
    settings: UserSettingsSchema.parse({ ...durable, personalPeriodNames: resolvedNames }),
    owner,
  };
}

export async function readSettings(): Promise<UserSettings> {
  return (await readSettingsSnapshot()).settings;
}

/** Reads and migrates the extension's single account-free local profile. */
export async function readLocalSettings(): Promise<UserSettings> {
  const [localValues, legacySync] = await Promise.all([
    getStoredValues('local', [STORAGE_KEYS.settings, STORAGE_KEYS.personalPeriodNames]),
    getStoredValues('sync', [STORAGE_KEYS.settings, STORAGE_KEYS.personalPeriodNames]),
  ]);
  const migrated = migrateUserSettings(
    localValues[STORAGE_KEYS.settings] ?? legacySync[STORAGE_KEYS.settings],
  );
  const names =
    validNames(localValues[STORAGE_KEYS.personalPeriodNames]) ??
    validNames(legacySync[STORAGE_KEYS.personalPeriodNames]) ??
    validNames(migrated.personalPeriodNames) ??
    { ...EMPTY_PERSONAL_PERIOD_NAMES };
  const settings = UserSettingsSchema.parse({ ...migrated, personalPeriodNames: names });

  await setStoredValues('local', {
    [STORAGE_KEYS.settings]: withoutPersonalPeriodNames(settings),
    [STORAGE_KEYS.personalPeriodNames]: settings.personalPeriodNames,
  });
  await Promise.all([
    removeStoredValues('local', [STORAGE_KEYS.personalPeriodNamesOwner]),
    removeStoredValues('sync', [
      STORAGE_KEYS.settings,
      STORAGE_KEYS.personalPeriodNames,
      STORAGE_KEYS.personalPeriodNamesOwner,
    ]),
    removeStoredValues('session', [
      STORAGE_KEYS.personalPeriodNames,
      STORAGE_KEYS.personalPeriodNamesOwner,
    ]),
  ]);
  return settings;
}

/** Persists the complete account-free personalization profile in chrome.storage.local. */
export async function writeLocalSettings(settings: UserSettings): Promise<UserSettings> {
  const parsed = migrateUserSettings(settings);
  await setStoredValues('local', {
    [STORAGE_KEYS.settings]: withoutPersonalPeriodNames(parsed),
    [STORAGE_KEYS.personalPeriodNames]: parsed.personalPeriodNames,
  });
  await Promise.all([
    removeStoredValues('local', [STORAGE_KEYS.personalPeriodNamesOwner]),
    removeStoredValues('sync', [
      STORAGE_KEYS.settings,
      STORAGE_KEYS.personalPeriodNames,
      STORAGE_KEYS.personalPeriodNamesOwner,
    ]),
  ]);
  return parsed;
}

export async function writeLocalPersonalPeriodNames(
  settings: UserSettings,
  personalPeriodNames: PersonalPeriodNames,
): Promise<UserSettings> {
  return writeLocalSettings({ ...settings, personalPeriodNames });
}

export async function clearLocalPersonalPeriodNames(): Promise<UserSettings> {
  const current = await readLocalSettings();
  return writeLocalSettings({
    ...current,
    personalPeriodNames: { ...EMPTY_PERSONAL_PERIOD_NAMES },
  });
}

export function resolveSettingsSnapshotForAccount(
  snapshot: StoredSettingsSnapshot,
  accountEmail: string,
): { settings: UserSettings; needsPersistence: boolean } {
  const account = normalizeSettingsAccountEmail(accountEmail);
  if (snapshot.owner === account) {
    return { settings: snapshot.settings, needsPersistence: false };
  }

  return {
    settings: UserSettingsSchema.parse({
      ...snapshot.settings,
      personalPeriodNames: { ...EMPTY_PERSONAL_PERIOD_NAMES },
    }),
    needsPersistence: true,
  };
}

export async function writeSettings(settings: UserSettings): Promise<UserSettings> {
  const parsed = migrateUserSettings(settings);
  await setStoredValue('local', STORAGE_KEYS.settings, withoutPersonalPeriodNames(parsed));
  return parsed;
}

export async function resetSettings(): Promise<UserSettings> {
  await Promise.all([
    removeStoredValues('local', [
      STORAGE_KEYS.settings,
      STORAGE_KEYS.personalPeriodNames,
      STORAGE_KEYS.personalPeriodNamesOwner,
      STORAGE_KEYS.popupBackgroundImage,
    ]),
    removeStoredValues('sync', [
      STORAGE_KEYS.settings,
      STORAGE_KEYS.personalPeriodNames,
      STORAGE_KEYS.personalPeriodNamesOwner,
    ]),
    removeStoredValues('session', [
      STORAGE_KEYS.personalPeriodNames,
      STORAGE_KEYS.personalPeriodNamesOwner,
    ]),
  ]);
  return structuredClone(DEFAULT_USER_SETTINGS);
}

export function normalizeSettingsAccountEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function writeAccountSettings(
  settings: UserSettings,
  accountEmail: string,
  options: SettingsWriteOptions = {},
): Promise<UserSettings> {
  const parsed = migrateUserSettings(settings);
  const normalizedAccount = normalizeSettingsAccountEmail(accountEmail);
  await withAuthSessionLock(async () => {
    const session = await readSession();
    const sessionMatches =
      session?.user.email.trim().toLowerCase() === normalizedAccount;
    if (!sessionMatches && !options.allowUnauthenticated) return;
    await setStoredValues('local', {
      [STORAGE_KEYS.settings]: withoutPersonalPeriodNames(parsed),
      [STORAGE_KEYS.personalPeriodNames]: parsed.personalPeriodNames,
      [STORAGE_KEYS.personalPeriodNamesOwner]: normalizedAccount,
    });
    await removeStoredValues('sync', [
      STORAGE_KEYS.settings,
      STORAGE_KEYS.personalPeriodNames,
      STORAGE_KEYS.personalPeriodNamesOwner,
    ]);
  });
  return parsed;
}

/** Reconciles account-linked labels before authenticated UI can render them. */
export async function readSettingsForAccount(
  accountEmail: string,
  options: SettingsWriteOptions = {},
): Promise<UserSettings> {
  const snapshot = await readSettingsSnapshot();
  const account = normalizeSettingsAccountEmail(accountEmail);
  const resolved = resolveSettingsSnapshotForAccount(snapshot, account);
  if (!resolved.needsPersistence) return resolved.settings;
  return writeAccountSettings(resolved.settings, account, options);
}

export async function writeSettingsForAccount(
  settings: UserSettings,
  accountEmail: string,
  options: SettingsWriteOptions = {},
): Promise<UserSettings> {
  return writeAccountSettings(settings, accountEmail, options);
}

/** Saves labels and their owner marker atomically in chrome.storage.local. */
export async function writePersonalPeriodNamesForAccount(
  settings: UserSettings,
  personalPeriodNames: PersonalPeriodNames,
  accountEmail: string,
  options: SettingsWriteOptions = {},
): Promise<UserSettings> {
  return writeAccountSettings({ ...settings, personalPeriodNames }, accountEmail, options);
}

/** Removes account-linked labels without disturbing general preferences. */
export async function clearAccountPersonalPeriodNames(): Promise<UserSettings> {
  const current = await readSettings();
  const cleared = UserSettingsSchema.parse({
    ...current,
    personalPeriodNames: { ...EMPTY_PERSONAL_PERIOD_NAMES },
  });
  await Promise.all([
    setStoredValue('local', STORAGE_KEYS.settings, withoutPersonalPeriodNames(cleared)),
    removeStoredValues('local', [
      STORAGE_KEYS.personalPeriodNames,
      STORAGE_KEYS.personalPeriodNamesOwner,
    ]),
    removeStoredValues('sync', [
      STORAGE_KEYS.settings,
      STORAGE_KEYS.personalPeriodNames,
      STORAGE_KEYS.personalPeriodNamesOwner,
    ]),
    removeStoredValues('session', [
      STORAGE_KEYS.personalPeriodNames,
      STORAGE_KEYS.personalPeriodNamesOwner,
    ]),
  ]);
  return cleared;
}
