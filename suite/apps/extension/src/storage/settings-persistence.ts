import {
  PersonalPeriodNamesSchema,
  UserSettingsSchema,
  type PersonalPeriodNames,
  type UserSettings,
} from '@bellframe/core';

import {
  writeLocalPersonalPeriodNames,
  writeLocalSettings,
  resetSettings,
} from './settings';

const SETTINGS_PERSISTENCE_MESSAGE = 'bellframe:persist-settings:v1' as const;

type PersistAllSettingsRequest = {
  type: typeof SETTINGS_PERSISTENCE_MESSAGE;
  operation: 'write';
  settings: UserSettings;
};

type PersistPersonalNamesRequest = {
  type: typeof SETTINGS_PERSISTENCE_MESSAGE;
  operation: 'write-personal-names';
  settings: UserSettings;
  personalPeriodNames: PersonalPeriodNames;
};

type ResetSettingsRequest = {
  type: typeof SETTINGS_PERSISTENCE_MESSAGE;
  operation: 'reset';
};

export type SettingsPersistenceRequest =
  | PersistAllSettingsRequest
  | PersistPersonalNamesRequest
  | ResetSettingsRequest;

type SettingsPersistenceResponse =
  | { ok: true; settings: UserSettings }
  | { ok: false; error: string };

export function isSettingsPersistenceRequest(value: unknown): value is SettingsPersistenceRequest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const request = value as Record<string, unknown>;
  if (request.type !== SETTINGS_PERSISTENCE_MESSAGE) return false;
  if (request.operation === 'reset') return true;
  if (
    (request.operation !== 'write' && request.operation !== 'write-personal-names') ||
    !UserSettingsSchema.safeParse(request.settings).success
  ) {
    return false;
  }
  return (
    request.operation === 'write' ||
    PersonalPeriodNamesSchema.safeParse(request.personalPeriodNames).success
  );
}

/** Runs in the extension worker so a popup may close without cancelling its last write. */
export async function handleSettingsPersistenceRequest(
  request: SettingsPersistenceRequest,
): Promise<UserSettings> {
  if (request.operation === 'reset') return resetSettings();
  if (request.operation === 'write-personal-names') {
    return writeLocalPersonalPeriodNames(
      request.settings,
      request.personalPeriodNames,
    );
  }
  return writeLocalSettings(request.settings);
}

async function sendToBackground(
  request: SettingsPersistenceRequest,
): Promise<UserSettings | null> {
  const runtime = globalThis.chrome?.runtime;
  if (!runtime || typeof runtime.sendMessage !== 'function') return null;

  try {
    const response: SettingsPersistenceResponse | undefined = await runtime.sendMessage(request);
    if (response?.ok) return response.settings;
    if (response && !response.ok) throw new Error(response.error);
    return null;
  } catch {
    // Dev previews and tests may provide storage without a running extension
    // worker. The direct path below preserves the same durable behavior there.
    return null;
  }
}

export async function persistLocalSettings(settings: UserSettings): Promise<UserSettings> {
  const request: PersistAllSettingsRequest = {
    type: SETTINGS_PERSISTENCE_MESSAGE,
    operation: 'write',
    settings,
  };
  return (await sendToBackground(request)) ?? writeLocalSettings(settings);
}

export async function persistLocalPersonalPeriodNames(
  settings: UserSettings,
  personalPeriodNames: PersonalPeriodNames,
): Promise<UserSettings> {
  const request: PersistPersonalNamesRequest = {
    type: SETTINGS_PERSISTENCE_MESSAGE,
    operation: 'write-personal-names',
    settings,
    personalPeriodNames,
  };
  return (
    (await sendToBackground(request)) ??
    writeLocalPersonalPeriodNames(settings, personalPeriodNames)
  );
}

export async function persistSettingsReset(): Promise<UserSettings> {
  const request: ResetSettingsRequest = {
    type: SETTINGS_PERSISTENCE_MESSAGE,
    operation: 'reset',
  };
  return (await sendToBackground(request)) ?? resetSettings();
}
