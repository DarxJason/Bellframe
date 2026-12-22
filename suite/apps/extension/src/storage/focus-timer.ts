import {
  createFocusTimer,
  getNextTimerAlarmAt,
  restoreFocusTimer,
  transitionFocusTimer,
  type FocusTimerEvent,
  type FocusTimerState,
} from '@bellframe/core';

import { getStoredValue, setStoredValue } from './chrome-storage';
import { ALARM_NAMES, STORAGE_KEYS } from './keys';

export async function readFocusTimer(nowMs = Date.now()): Promise<FocusTimerState> {
  const stored = await getStoredValue<unknown>('local', STORAGE_KEYS.focusTimer);
  return stored === undefined
    ? createFocusTimer(undefined, nowMs)
    : restoreFocusTimer(stored, nowMs);
}

export async function writeFocusTimer(state: FocusTimerState): Promise<void> {
  await setStoredValue('local', STORAGE_KEYS.focusTimer, state);
}

export async function scheduleFocusAlarm(state: FocusTimerState): Promise<void> {
  if (!globalThis.chrome?.alarms) return;
  await chrome.alarms.clear(ALARM_NAMES.focusPhase);
  const when = getNextTimerAlarmAt(state);
  if (when !== null) await chrome.alarms.create(ALARM_NAMES.focusPhase, { when });
}

export async function updateFocusTimer(
  event: FocusTimerEvent,
  nowMs = Date.now(),
): Promise<FocusTimerState> {
  const current = await readFocusTimer(nowMs);
  const next = transitionFocusTimer(current, event, nowMs);
  await writeFocusTimer(next);
  await scheduleFocusAlarm(next);
  return next;
}

export async function restoreAndPersistFocusTimer(nowMs = Date.now()): Promise<FocusTimerState> {
  const current = await readFocusTimer(nowMs);
  const restored = restoreFocusTimer(current, nowMs);
  await writeFocusTimer(restored);
  await scheduleFocusAlarm(restored);
  return restored;
}
