import {
  blocksForDivision,
  getCurrentWeekStart,
  zonedDateTimeToEpochMs,
  type Division,
  type PublishedWeek,
  type UserSettings,
} from '@bellframe/core';

import type { ExtensionSession } from '../auth/types';
import { SCHOOL_TIMEZONE } from '../config';
import { getStoredValue, removeStoredValue, setStoredValue } from '../storage/chrome-storage';
import { STORAGE_KEYS } from '../storage/keys';
import { readPopupBackgroundImage, type PopupBackgroundImage } from '../storage/background-image';
import {
  POPUP_STARTUP_VERSION,
  parsePopupStartupRecord,
  type PopupStartupRecord,
  type PopupStartupTheme,
} from './instant-model';
import { createPopupAppearance } from './appearance';

function startupDays(week: PublishedWeek, division: Division): PopupStartupRecord['days'] {
  return week.days.map((day) => ({
    date: day.date,
    isSchoolDay: day.marker.isSchoolDay,
    blocks: [...blocksForDivision(day, division)]
      .sort(
        (left, right) =>
          left.startTime.localeCompare(right.startTime) ||
          left.endTime.localeCompare(right.endTime) ||
          left.id.localeCompare(right.id),
      )
      .map((block) => ({
        name: block.name,
        type: block.type,
        startTime: block.startTime,
        endTime: block.endTime,
        startMs: zonedDateTimeToEpochMs(day.date, block.startTime, SCHOOL_TIMEZONE),
        endMs: zonedDateTimeToEpochMs(day.date, block.endTime, SCHOOL_TIMEZONE),
        ...(block.period ? { period: block.period } : {}),
        ...(block.courseLabel ? { courseLabel: block.courseLabel } : {}),
      })),
  }));
}

export function createPopupStartupSnapshot(
  session: ExtensionSession,
  settings: UserSettings,
  week: PublishedWeek,
  validatedAtMs: number,
  backgroundImage: PopupBackgroundImage | null = null,
): PopupStartupRecord | null {
  if (!session.user.emailVerified) return null;
  if (week.weekStart !== getCurrentWeekStart(new Date(), SCHOOL_TIMEZONE)) return null;
  const appearance = createPopupAppearance(
    settings,
    week.themes,
    backgroundImage,
    globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
  );
  const themeTokens = appearance.tokens satisfies PopupStartupTheme;
  return {
    version: POPUP_STARTUP_VERSION,
    scope: 'public',
    weekStart: week.weekStart,
    validatedAtMs,
    settings: {
      theme: settings.theme,
      visualStyle: settings.visualStyle,
      timeFormat: settings.timeFormat,
      showSeconds: settings.showSeconds,
      reducedMotion: settings.reducedMotion,
      defaultTab: settings.defaultTab,
      focusMode: settings.focusMode,
      accentColor: settings.accentColor,
      backgroundColor: settings.backgroundColor,
      backgroundImageEnabled: settings.backgroundImageEnabled,
      personalPeriodNames: { ...settings.personalPeriodNames },
      division: settings.division,
    },
    themeTokens,
    appearance: {
      ...(appearance.backgroundImagePreview
        ? { backgroundImagePreview: appearance.backgroundImagePreview }
        : {}),
      ...(appearance.backgroundImageColor
        ? { backgroundImageColor: appearance.backgroundImageColor }
        : {}),
    },
    days: startupDays(week, settings.division),
  };
}

function popupStartupRecordsMatch(
  current: PopupStartupRecord | null,
  next: PopupStartupRecord,
): boolean {
  if (!current) return false;
  if (
    current.version !== next.version ||
    current.scope !== next.scope ||
    current.weekStart !== next.weekStart ||
    current.validatedAtMs !== next.validatedAtMs
  ) {
    return false;
  }
  return JSON.stringify(current) === JSON.stringify(next);
}

async function persistPopupStartupRecord(
  record: PopupStartupRecord,
): Promise<void> {
  const current = parsePopupStartupRecord(
    await getStoredValue<unknown>('local', STORAGE_KEYS.popupStartup),
  );
  if (popupStartupRecordsMatch(current, record)) return;
  await Promise.all([
    setStoredValue('local', STORAGE_KEYS.popupStartup, record),
    removeStoredValue('session', STORAGE_KEYS.popupStartup),
  ]);
}

export async function writePopupStartupSnapshot(
  session: ExtensionSession,
  settings: UserSettings,
  week: PublishedWeek,
  validatedAtMs: number,
): Promise<void> {
  const backgroundImage =
    settings.visualStyle !== 'neo' && settings.backgroundImageEnabled
      ? await readPopupBackgroundImage()
      : null;
  const record = createPopupStartupSnapshot(
    session,
    settings,
    week,
    validatedAtMs,
    backgroundImage,
  );
  if (!record) return;
  await persistPopupStartupRecord(record);
}

export async function updatePopupStartupSchedule(
  week: PublishedWeek,
  validatedAtMs: number,
): Promise<void> {
  const current = parsePopupStartupRecord(await getStoredValue('local', STORAGE_KEYS.popupStartup));
  if (!current || week.weekStart !== getCurrentWeekStart(new Date(), SCHOOL_TIMEZONE)) return;
  if (current.validatedAtMs === validatedAtMs) return;
  const next: PopupStartupRecord = {
    ...current,
    weekStart: week.weekStart,
    validatedAtMs,
    days: startupDays(week, current.settings.division ?? 'us'),
  };
  await Promise.all([
    setStoredValue('local', STORAGE_KEYS.popupStartup, { ...next }),
    removeStoredValue('session', STORAGE_KEYS.popupStartup),
  ]);
}
