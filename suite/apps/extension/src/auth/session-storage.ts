import { z } from 'zod';

import {
  getStoredValue,
  getStoredValues,
  removeStoredValues,
  setStoredValues,
} from '../storage/chrome-storage';
import { STORAGE_KEYS } from '../storage/keys';
import { ExtensionSessionSchema, type ExtensionSession } from './types';

const REFRESH_TOKEN_RECORD_SCHEMA = z.object({
  refreshToken: z.string().min(1).max(8192),
  updatedAt: z.number().finite().positive(),
});

const LEGACY_FULL_SESSION_KEY = STORAGE_KEYS.authSession;

export type PersistedRefreshToken = {
  refreshToken: string;
  legacy: boolean;
};

function accountEmailFromStartup(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || !('accountEmail' in value)) return null;
  const email = (value as { accountEmail?: unknown }).accountEmail;
  return typeof email === 'string' ? email.trim().toLowerCase() : null;
}

/**
 * The short-lived bearer session is deliberately confined to storage.session.
 * Only the rotated refresh credential is durable, and it is never placed in
 * sync storage or exposed to content scripts in supported Chrome contexts.
 */
export async function readSession(): Promise<ExtensionSession | null> {
  const value = await getStoredValue<unknown>('session', STORAGE_KEYS.authSession);
  const parsed = ExtensionSessionSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  if (value !== undefined) {
    await removeStoredValues('session', [STORAGE_KEYS.authSession]);
  }
  return null;
}

export async function readPersistedRefreshToken(): Promise<PersistedRefreshToken | null> {
  const value = await getStoredValue<unknown>('local', STORAGE_KEYS.authRefreshToken);
  const parsed = REFRESH_TOKEN_RECORD_SCHEMA.safeParse(value);
  if (parsed.success) {
    // A previous interrupted migration may have left the legacy full session
    // beside the canonical credential. Remove it without reading its bearer.
    await removeStoredValues('local', [LEGACY_FULL_SESSION_KEY]);
    return { refreshToken: parsed.data.refreshToken, legacy: false };
  }
  if (value !== undefined) {
    await removeStoredValues('local', [STORAGE_KEYS.authRefreshToken]);
  }

  // Versions before the OAuth bridge stored the complete bearer session in
  // local storage. Never authorize from that record; use only its refresh
  // credential and let the bridge return the canonical, server-verified user.
  const legacyValue = await getStoredValue<unknown>('local', LEGACY_FULL_SESSION_KEY);
  const legacy = ExtensionSessionSchema.safeParse(legacyValue);
  if (legacy.success) {
    // Strip the old access-bearing record before attempting the network call.
    // The refresh credential is still opaque and will be validated/rotated by
    // the OAuth bridge before it can create an active session.
    await Promise.all([
      setStoredValues('local', {
        [STORAGE_KEYS.authRefreshToken]: {
          refreshToken: legacy.data.refreshToken,
          updatedAt: Date.now(),
        },
      }),
      removeStoredValues('local', [LEGACY_FULL_SESSION_KEY]),
    ]);
    return { refreshToken: legacy.data.refreshToken, legacy: true };
  }
  if (legacyValue !== undefined) {
    await removeStoredValues('local', [LEGACY_FULL_SESSION_KEY]);
  }
  return null;
}

export async function writeSession(
  session: ExtensionSession,
  options: { preserveProtectedState?: boolean } = {},
): Promise<void> {
  const parsed = ExtensionSessionSchema.parse(session);
  const nextOwner = parsed.user.email.trim().toLowerCase();
  const [sessionValues, localValues] = await Promise.all([
    getStoredValues('session', [
      STORAGE_KEYS.authSession,
      STORAGE_KEYS.popupStartup,
      STORAGE_KEYS.scheduleCacheOwner,
      STORAGE_KEYS.personalPeriodNamesOwner,
    ]),
    getStoredValues('local', [
      STORAGE_KEYS.popupStartup,
      STORAGE_KEYS.scheduleCacheOwner,
      STORAGE_KEYS.personalPeriodNamesOwner,
    ]),
  ]);
  const current = ExtensionSessionSchema.safeParse(sessionValues[STORAGE_KEYS.authSession]);
  const owners = [
    current.success ? current.data.user.email.trim().toLowerCase() : null,
    accountEmailFromStartup(sessionValues[STORAGE_KEYS.popupStartup]),
    accountEmailFromStartup(localValues[STORAGE_KEYS.popupStartup]),
    typeof sessionValues[STORAGE_KEYS.scheduleCacheOwner] === 'string'
      ? String(sessionValues[STORAGE_KEYS.scheduleCacheOwner]).trim().toLowerCase()
      : null,
    typeof localValues[STORAGE_KEYS.scheduleCacheOwner] === 'string'
      ? String(localValues[STORAGE_KEYS.scheduleCacheOwner]).trim().toLowerCase()
      : null,
    typeof localValues[STORAGE_KEYS.personalPeriodNamesOwner] === 'string'
      ? String(localValues[STORAGE_KEYS.personalPeriodNamesOwner]).trim().toLowerCase()
      : null,
  ].filter((owner): owner is string => Boolean(owner));
  const accountChanged =
    owners.some((owner) => owner !== nextOwner) ||
    (!current.success && options.preserveProtectedState !== true && owners.length === 0);
  if (accountChanged) {
    await Promise.all([
      removeStoredValues('session', [
        STORAGE_KEYS.popupStartup,
        STORAGE_KEYS.scheduleCache,
        STORAGE_KEYS.scheduleCacheOwner,
      ]),
      removeStoredValues('local', [
        STORAGE_KEYS.popupStartup,
        STORAGE_KEYS.scheduleCache,
        STORAGE_KEYS.scheduleCacheOwner,
      ]),
    ]);
  }
  await Promise.all([
    setStoredValues('session', { [STORAGE_KEYS.authSession]: parsed }),
    setStoredValues('local', {
      [STORAGE_KEYS.authRefreshToken]: {
        refreshToken: parsed.refreshToken,
        updatedAt: Date.now(),
      },
    }),
    removeStoredValues('local', [LEGACY_FULL_SESSION_KEY]),
  ]);
}

export async function clearSession(): Promise<void> {
  await removeStoredValues('session', [
    STORAGE_KEYS.authSession,
    STORAGE_KEYS.popupStartup,
    STORAGE_KEYS.scheduleCacheOwner,
  ]);
  await removeStoredValues('local', [
    STORAGE_KEYS.authRefreshToken,
    LEGACY_FULL_SESSION_KEY,
    STORAGE_KEYS.popupStartup,
    STORAGE_KEYS.scheduleCacheOwner,
  ]);
}
