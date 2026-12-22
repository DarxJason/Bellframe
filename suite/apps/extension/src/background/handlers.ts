import { getNextTimerAlarmAt, restoreFocusTimer } from '@bellframe/core/focus-timer';

import { createPublicSession } from '../auth/public-session';
import { clearSession } from '../auth/session-storage';
import { syncCurrentWeek } from '../api/schedule-sync';
import { getStoredValues } from '../storage/chrome-storage';
import { readFocusTimer, scheduleFocusAlarm, writeFocusTimer } from '../storage/focus-timer';
import { ALARM_NAMES, STORAGE_KEYS } from '../storage/keys';
import { parseLocalSettingsValues, readLocalSettings } from '../storage/settings';
import {
  handleSettingsPersistenceRequest,
  isSettingsPersistenceRequest,
} from '../storage/settings-persistence';

const SCHEDULE_PERIOD_MINUTES = 30;

async function ensureScheduleAlarm(): Promise<void> {
  const values = await getStoredValues('local', [STORAGE_KEYS.settings]);
  const settings = parseLocalSettingsValues(values);
  const existing = await chrome.alarms.get(ALARM_NAMES.scheduleSync);
  if (!settings.autoRefresh) {
    if (existing) await chrome.alarms.clear(ALARM_NAMES.scheduleSync);
    return;
  }
  if (existing?.periodInMinutes === SCHEDULE_PERIOD_MINUTES) return;
  await chrome.alarms.create(ALARM_NAMES.scheduleSync, {
    delayInMinutes: 1,
    periodInMinutes: SCHEDULE_PERIOD_MINUTES,
  });
}

async function ensureFocusAlarm(): Promise<void> {
  const state = await readFocusTimer();
  const when = getNextTimerAlarmAt(state);
  const existing = await chrome.alarms.get(ALARM_NAMES.focusPhase);
  if (when === null) {
    if (existing) await chrome.alarms.clear(ALARM_NAMES.focusPhase);
    return;
  }
  if (existing && Math.abs(existing.scheduledTime - when) < 1_000) return;
  await chrome.alarms.create(ALARM_NAMES.focusPhase, { when });
}

async function syncSchedule(): Promise<void> {
  try {
    await syncCurrentWeek({ session: createPublicSession() });
  } catch {
    // The popup surfaces refresh errors. A transient worker sync stays quiet.
  }
}

async function advanceFocusTimer(): Promise<void> {
  const now = Date.now();
  const current = await readFocusTimer(now);
  const restored = restoreFocusTimer(current, now);
  await writeFocusTimer(restored);
  await scheduleFocusAlarm(restored);
}

export async function handleInstalled(): Promise<void> {
  // Installation/update is the only worker lifecycle that performs legacy
  // settings migration and cleanup writes.
  await readLocalSettings();
  await Promise.all([ensureScheduleAlarm(), ensureFocusAlarm()]);
}

/** Fresh installs open the welcome page that shows how to pin Bellframe. Updates stay quiet. */
export async function openWelcomeOnInstall(reason: string): Promise<void> {
  if (reason !== 'install') return;
  await chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
}

/** Clear sessions only when crossing the designated major version boundary. */
export async function signOutOnMajorUpdate(
  reason: string,
  previousVersion: string | undefined,
): Promise<void> {
  const currentMajor = Number.parseInt(chrome.runtime.getManifest().version, 10);
  if (reason !== 'update' || Number.parseInt(previousVersion ?? '', 10) >= currentMajor) return;
  await clearSession();
}

export async function handleStartup(): Promise<void> {
  // Startup is read-only unless an alarm is genuinely missing or outdated.
  await Promise.all([ensureScheduleAlarm(), ensureFocusAlarm()]);
}

export async function handleAlarm(alarm: chrome.alarms.Alarm): Promise<void> {
  if (alarm.name === ALARM_NAMES.scheduleSync) await syncSchedule();
  if (alarm.name === ALARM_NAMES.focusPhase) await advanceFocusTimer();
}

export async function handleStorageChange(
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: chrome.storage.AreaName,
): Promise<void> {
  if (areaName === 'local' && changes[STORAGE_KEYS.settings]) await ensureScheduleAlarm();
  if (areaName === 'local' && changes[STORAGE_KEYS.focusTimer]) await ensureFocusAlarm();
}

export async function handleSettingsMessage(message: unknown) {
  if (!isSettingsPersistenceRequest(message)) {
    throw new Error('Invalid settings persistence request.');
  }
  return handleSettingsPersistenceRequest(message);
}
