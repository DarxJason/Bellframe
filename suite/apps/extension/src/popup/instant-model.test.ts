import {
  DEFAULT_USER_SETTINGS,
  SCHOOL_BELL_DELAY_MS,
  createDemoPublishedWeek,
  getCurrentWeekStart,
} from '@bellframe/core';
import { describe, expect, it, vi } from 'vitest';

import { createPublicSession } from '../auth/public-session';
import type { PopupBackgroundImage } from '../storage/background-image';
import { SCHOOL_TIMEZONE } from '../config';
import { STORAGE_KEYS } from '../storage/keys';
import {
  evaluatePopupStartup,
  parseTrustedPopupStartup,
  readTrustedPopupStartup,
  type PopupStartupRecord,
} from './instant-model';
import { createPopupStartupSnapshot } from './startup-record';

function record(): PopupStartupRecord {
  const weekStart = getCurrentWeekStart(new Date(), SCHOOL_TIMEZONE);
  const created = createPopupStartupSnapshot(
    createPublicSession(),
    DEFAULT_USER_SETTINGS,
    createDemoPublishedWeek(weekStart),
    Date.now(),
  );
  if (!created) throw new Error('expected current-week startup record');
  return created;
}

function firstBlock(startup: PopupStartupRecord) {
  const block = startup.days.flatMap((day) => day.blocks)[0];
  if (!block) throw new Error('expected demo startup record to include blocks');
  return block;
}

function instantOptions(now: Date) {
  return {
    timezone: SCHOOL_TIMEZONE,
    now,
  };
}

describe('popup instant startup model', () => {
  it('stores the chosen division so the instant view shows Middle School times', () => {
    const weekStart = getCurrentWeekStart(new Date(), SCHOOL_TIMEZONE);
    const startup = createPopupStartupSnapshot(
      createPublicSession(),
      { ...DEFAULT_USER_SETTINGS, division: 'ms' },
      createDemoPublishedWeek(weekStart),
      Date.now(),
    );
    const lunch = startup?.days[0]?.blocks.find((block) => block.type === 'lunch');

    expect(startup?.settings.division).toBe('ms');
    expect(lunch?.startTime).toBe('11:30');
    expect(record().days[0]?.blocks.find((block) => block.type === 'lunch')?.startTime).toBe(
      '11:15',
    );
    expect(
      parseTrustedPopupStartup(startup, instantOptions(new Date(firstBlock(startup!).startMs))),
    ).toEqual(startup);
  });

  it('accepts only a current-week version-6 public startup record', () => {
    const startup = record();
    const now = new Date(firstBlock(startup).startMs + 5 * 60_000);

    expect(parseTrustedPopupStartup(startup, instantOptions(now))).toEqual(startup);
    expect(parseTrustedPopupStartup({ ...startup, scope: 'account' }, instantOptions(now))).toBeNull();
    expect(parseTrustedPopupStartup({ ...startup, version: 5 }, instantOptions(now))).toBeNull();
    expect(parseTrustedPopupStartup({ ...startup, days: 'corrupted' }, instantOptions(now))).toBeNull();
  });

  it('does one array-based local read for the public startup snapshot', async () => {
    const startup = record();
    const now = new Date(firstBlock(startup).startMs + 5 * 60_000);
    const get = vi.fn((keys: readonly string[]) => {
      expect(keys).toEqual([STORAGE_KEYS.popupStartup]);
      return Promise.resolve({
        [STORAGE_KEYS.popupStartup]: startup,
      });
    });

    await expect(
      readTrustedPopupStartup(
        { get },
        STORAGE_KEYS.popupStartup,
        instantOptions(now),
      ),
    ).resolves.toEqual(startup);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('evaluates the precomputed snapshot without core React or UI dependencies', () => {
    const startup = record();
    const block = startup.days
      .flatMap((day) => day.blocks)
      .find((candidate) => candidate.type !== 'passing')!;
    const result = evaluatePopupStartup(
      startup,
      new Date(block.startMs + Math.floor((block.endMs - block.startMs) / 2)),
      SCHOOL_TIMEZONE,
    );

    expect(result.currentBlock?.name).toBe(block.name);
    expect(result.secondsRemaining).toBeGreaterThan(0);
    expect(result.progress).toBeGreaterThan(0);
    expect(result.progress).toBeLessThan(1);
  });

  it('applies the bell delay to instant-startup countdown boundaries', () => {
    const startup = record();
    const block = firstBlock(startup);

    const beforeBell = evaluatePopupStartup(startup, new Date(block.startMs - 1), SCHOOL_TIMEZONE);
    expect(beforeBell.state).toBe('before-school');
    expect(beforeBell.secondsRemaining).toBe(1);

    const afterBell = evaluatePopupStartup(
      startup,
      new Date(block.startMs + SCHOOL_BELL_DELAY_MS),
      SCHOOL_TIMEZONE,
    );
    expect(afterBell.currentBlock?.name).toBe(block.name);
  });

  it('keeps only a compact appearance preview in the protected startup record', () => {
    const weekStart = getCurrentWeekStart(new Date(), SCHOOL_TIMEZONE);
    const background: PopupBackgroundImage = {
      version: 1,
      mimeType: 'image/webp',
      dataUrl: 'data:image/webp;base64,QUJDREVGR0g=',
      previewDataUrl: 'data:image/webp;base64,AQID',
      storedBytes: 8,
      width: 1200,
      height: 800,
      fallbackColor: '#071A39',
      updatedAtMs: Date.now(),
    };
    const startup = createPopupStartupSnapshot(
      createPublicSession(),
      {
        ...DEFAULT_USER_SETTINGS,
        visualStyle: 'basic',
        theme: 'dark',
        backgroundImageEnabled: true,
      },
      createDemoPublishedWeek(weekStart),
      Date.now(),
      background,
    );

    expect(startup?.appearance).toMatchObject({
      backgroundImagePreview: background.previewDataUrl,
      backgroundImageColor: '#071A39',
    });
    expect(JSON.stringify(startup)).not.toContain(background.dataUrl);

    const neoStartup = createPopupStartupSnapshot(
      createPublicSession(),
      {
        ...DEFAULT_USER_SETTINGS,
        backgroundImageEnabled: true,
      },
      createDemoPublishedWeek(weekStart),
      Date.now(),
      background,
    );
    expect(neoStartup?.appearance).toEqual({});
  });
});
