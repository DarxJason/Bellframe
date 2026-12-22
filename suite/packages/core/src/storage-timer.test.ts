import { describe, expect, it } from 'vitest';

import {
  createScheduleCache,
  getCacheFreshness,
  isCacheStale,
  parseScheduleCache,
  selectValidCacheUpdate,
  touchScheduleCache,
} from './cache';
import { DEMO_PUBLISHED_WEEK } from './demo';
import { contrastRatio, deriveAdaptiveAppearance } from './appearance';
import {
  createFocusTimer,
  getFocusTimerRemaining,
  getNextTimerAlarmAt,
  restoreFocusTimer,
  transitionFocusTimer,
} from './focus-timer';
import {
  DEFAULT_USER_SETTINGS,
  getPersonalizablePeriod,
  getPersonalizedBlockName,
  getPersonalizedScheduleStatusText,
  migrateUserSettings,
  resolveTheme,
} from './settings';
import type { ScheduleBlock } from './contracts';

describe('schedule cache', () => {
  it('creates and parses a validated cache record', () => {
    const cache = createScheduleCache(DEMO_PUBLISHED_WEEK, 1000, '"demo-etag"');
    expect(parseScheduleCache(cache)).toEqual(cache);
    expect(cache.data.days).toHaveLength(7);
    expect(cache.etag).toBe('"demo-etag"');
  });

  it('rejects malformed cache data', () => {
    expect(parseScheduleCache({ schemaVersion: 1, data: { version: 'bad' } })).toBeNull();
  });

  it('labels fresh, stale, and expired cache at exact thresholds', () => {
    const cache = createScheduleCache(DEMO_PUBLISHED_WEEK, 1000);
    expect(getCacheFreshness(cache, 1999, 1000, 2000).status).toBe('fresh');
    expect(getCacheFreshness(cache, 2000, 1000, 2000)).toMatchObject({
      status: 'stale',
      stale: true,
      expired: false,
    });
    expect(getCacheFreshness(cache, 3000, 1000, 2000).status).toBe('expired');
    expect(isCacheStale(cache, 2000, 1000)).toBe(true);
  });

  it('never replaces a valid cache with malformed or older server data', () => {
    const current = createScheduleCache(DEMO_PUBLISHED_WEEK, 1000);
    expect(selectValidCacheUpdate(current, { malformed: true }, 2000)).toBe(current);
    const older = {
      ...DEMO_PUBLISHED_WEEK,
      version: 'old',
      publishedAt: '2026-01-01T00:00:00.000Z',
    };
    expect(selectValidCacheUpdate(current, older, 2000)).toBe(current);
  });

  it('refreshes validation time after a matching ETag/version', () => {
    const current = createScheduleCache(DEMO_PUBLISHED_WEEK, 1000, '"one"');
    const updated = selectValidCacheUpdate(current, DEMO_PUBLISHED_WEEK, 2000, '"one"');
    expect(updated?.validatedAtMs).toBe(2000);
    expect(touchScheduleCache(current, 3000).validatedAtMs).toBe(3000);
  });
});

describe('focus timer persistence', () => {
  const config = { focusDurationSeconds: 60, breakDurationSeconds: 60 };

  it('starts, pauses, resumes, and exposes the next alarm timestamp', () => {
    let timer = createFocusTimer(config, 0);
    timer = transitionFocusTimer(timer, { type: 'start' }, 0);
    expect(timer.status).toBe('running');
    expect(getNextTimerAlarmAt(timer)).toBe(60_000);
    timer = transitionFocusTimer(timer, { type: 'pause' }, 30_000);
    expect(timer).toMatchObject({ status: 'paused', remainingSeconds: 30, endsAtMs: null });
    expect(restoreFocusTimer(timer, 500_000).remainingSeconds).toBe(30);
    timer = transitionFocusTimer(timer, { type: 'resume' }, 100_000);
    expect(timer.endsAtMs).toBe(130_000);
    expect(getFocusTimerRemaining(timer, 115_000)).toBe(15);
  });

  it('restores phase and completed sessions after popup closure', () => {
    const running = transitionFocusTimer(createFocusTimer(config, 0), { type: 'start' }, 0);
    const atFirstBoundary = restoreFocusTimer(running, 60_000);
    expect(atFirstBoundary).toMatchObject({
      phase: 'break',
      completedSessions: 1,
      remainingSeconds: 60,
    });
    const atBreakBoundary = restoreFocusTimer(running, 120_000);
    expect(atBreakBoundary).toMatchObject({
      phase: 'focus',
      completedSessions: 1,
      remainingSeconds: 60,
    });
    const muchLater = restoreFocusTimer(running, 300_000);
    expect(muchLater).toMatchObject({ phase: 'break', completedSessions: 3 });
  });

  it('supports skip, reset, and configuration changes as pure transitions', () => {
    let timer = transitionFocusTimer(createFocusTimer(config, 0), { type: 'start' }, 0);
    timer = transitionFocusTimer(timer, { type: 'skip' }, 10_000);
    expect(timer).toMatchObject({ phase: 'break', remainingSeconds: 60, completedSessions: 0 });
    timer = transitionFocusTimer(timer, { type: 'reset' }, 20_000);
    expect(timer).toMatchObject({ phase: 'focus', status: 'idle', completedSessions: 0 });
    timer = transitionFocusTimer(
      timer,
      { type: 'configure', config: { focusDurationSeconds: 120, breakDurationSeconds: 90 } },
      30_000,
    );
    expect(timer).toMatchObject({ remainingSeconds: 120, completedSessions: 0 });
  });

  it('fails closed to a safe default for corrupted persisted state', () => {
    const restored = restoreFocusTimer({ status: 'running', endsAtMs: 'oops' }, 1000);
    expect(restored.status).toBe('idle');
    expect(restored.remainingSeconds).toBe(25 * 60);
  });
});

describe('settings migration and theme fallback', () => {
  it('restores defaults for missing settings and preserves known legacy fields', () => {
    expect(migrateUserSettings(null)).toEqual(DEFAULT_USER_SETTINGS);
    expect(
      migrateUserSettings({
        theme: 'dark',
        timeFormat: '24h',
        showSeconds: false,
        defaultTab: 'tools',
      }),
    ).toMatchObject({
      schemaVersion: 6,
      theme: 'dark',
      visualStyle: 'neo',
      timeFormat: '24h',
      showSeconds: false,
      defaultTab: 'widgets',
      personalPeriodNames: {
        '1': '',
        '2': '',
        '3': '',
        '4': '',
        '5': '',
        '6': '',
        '7': '',
      },
    });
  });

  it('migrates schema-v5 settings to the default Lightning widget layout', () => {
    const versionFive = {
      ...DEFAULT_USER_SETTINGS,
      schemaVersion: 5,
      defaultTab: 'tools',
    } as Record<string, unknown>;
    delete versionFive.widgetLayout;

    expect(migrateUserSettings(versionFive)).toMatchObject({
      schemaVersion: 6,
      defaultTab: 'widgets',
      widgetLayout: {
        drawerCollapsed: false,
        pinned: ['lightning-alert'],
        splitRatio: 0.5,
      },
    });
  });

  it('cleans invalid and duplicate pins, limits them to two, and clamps the split', () => {
    expect(
      migrateUserSettings({
        ...DEFAULT_USER_SETTINGS,
        schemaVersion: 5,
        widgetLayout: {
          drawerCollapsed: true,
          pinned: ['calculator', 'calculator', 'not-a-widget', 'house-points', 'focus-timer'],
          splitRatio: 0.9,
        },
      }),
    ).toMatchObject({
      widgetLayout: {
        drawerCollapsed: true,
        pinned: ['calculator', 'house-points'],
        splitRatio: 0.65,
      },
    });
  });

  it('migrates version-one settings and normalizes optional period names', () => {
    const legacySettings = {
      ...DEFAULT_USER_SETTINGS,
    } as Record<string, unknown>;
    delete legacySettings.personalPeriodNames;
    const migratedLegacy = migrateUserSettings({ ...legacySettings, schemaVersion: 1 });
    expect(migratedLegacy.schemaVersion).toBe(6);
    expect(migratedLegacy.personalPeriodNames).toEqual(DEFAULT_USER_SETTINGS.personalPeriodNames);

    const migratedNames = migrateUserSettings({
      ...legacySettings,
      schemaVersion: 1,
      personalPeriodNames: { '1': '  Biology  ', '2': '', '8': 'Ignored' },
    });
    expect(migratedNames.personalPeriodNames).toEqual({
      ...DEFAULT_USER_SETTINGS.personalPeriodNames,
      '1': 'Biology',
    });
  });

  it('retires Liquid Glass settings and accepts Personalization as the default tab', () => {
    expect(
      migrateUserSettings({
        ...DEFAULT_USER_SETTINGS,
        theme: 'liquid-glass',
        defaultTab: 'personalization',
      }),
    ).toMatchObject({
      theme: 'light',
      visualStyle: 'neo',
      defaultTab: 'personalization',
    });
  });

  it('preserves saved color schemes across visual styles', () => {
    expect(
      migrateUserSettings({
        ...DEFAULT_USER_SETTINGS,
        theme: 'dark',
        visualStyle: 'neo',
      }),
    ).toMatchObject({ theme: 'dark', visualStyle: 'neo' });

    expect(
      migrateUserSettings({
        ...DEFAULT_USER_SETTINGS,
        theme: 'dark',
        visualStyle: 'basic',
      }),
    ).toMatchObject({ theme: 'dark', visualStyle: 'basic' });
  });

  it('migrates the removed Glass style to Cards', () => {
    expect(
      migrateUserSettings({
        ...DEFAULT_USER_SETTINGS,
        schemaVersion: 4,
        theme: 'dark',
        visualStyle: 'glass',
        glassTransparency: 65,
      }),
    ).toMatchObject({
      schemaVersion: 6,
      theme: 'dark',
      visualStyle: 'basic',
    });
  });

  it('personalizes only exact class periods 1-7 without mutating schedule data', () => {
    const settings = {
      ...DEFAULT_USER_SETTINGS,
      personalPeriodNames: {
        ...DEFAULT_USER_SETTINGS.personalPeriodNames,
        '1': 'Geometry',
        '5': 'Chemistry',
      },
    };
    const block: ScheduleBlock = {
      id: 'class-one',
      name: 'Period 1P',
      period: ' 1p ',
      type: 'class',
      startTime: '08:00',
      endTime: '08:45',
      sortOrder: 10,
    };
    const original = structuredClone(block);

    expect(getPersonalizablePeriod(block)).toBe('1');
    expect(getPersonalizedBlockName(block, settings)).toBe('Geometry');
    expect(block).toEqual(original);

    for (const period of ['01', '1 P', 'Period 1', '10', '1/2']) {
      expect(getPersonalizedBlockName({ ...block, period }, settings)).toBe('Period 1P');
    }
    for (const type of ['lunch', 'advisory', 'assembly', 'special'] as const) {
      expect(getPersonalizedBlockName({ ...block, type, period: '1' }, settings)).toBe('Period 1P');
    }

    // Former combined US/MS labels are now plain periods, so they personalize in both divisions.
    const usFifth = DEMO_PUBLISHED_WEEK.days[0]!.blocks.find(
      (candidate) => candidate.period === '5P',
    );
    const msFifth = DEMO_PUBLISHED_WEEK.days[0]!.msBlocks?.find(
      (candidate) => candidate.period === '5P',
    );
    const named = {
      ...settings,
      personalPeriodNames: { ...settings.personalPeriodNames, '5': 'Art' },
    };
    expect(usFifth && getPersonalizedBlockName(usFifth, named)).toBe('Art');
    expect(msFifth && getPersonalizedBlockName(msFifth, named)).toBe('Art');
    expect(usFifth?.startTime).not.toBe(msFifth?.startTime);
  });

  it('personalizes active and between-block transition text', () => {
    const settings = {
      ...DEFAULT_USER_SETTINGS,
      personalPeriodNames: {
        ...DEFAULT_USER_SETTINGS.personalPeriodNames,
        '3': 'Studio Art',
      },
    };
    const block: ScheduleBlock = {
      id: 'class-three',
      name: 'Period 3P',
      period: '3P',
      type: 'class',
      startTime: '10:00',
      endTime: '10:45',
      sortOrder: 10,
    };
    const base = {
      previousBlock: null,
      secondsRemaining: 60,
      progress: 0.5,
      warnings: [],
    } as const;

    expect(
      getPersonalizedScheduleStatusText(
        {
          ...base,
          state: 'active-block',
          currentBlock: block,
          nextBlock: null,
          statusText: 'Period 3P is in progress',
        },
        settings,
      ),
    ).toBe('Studio Art is in progress');
    expect(
      getPersonalizedScheduleStatusText(
        {
          ...base,
          state: 'between-blocks',
          currentBlock: null,
          nextBlock: block,
          statusText: 'Passing time until Period 3P',
        },
        settings,
      ),
    ).toBe('Passing time until Studio Art');
  });

  it('falls back safely when a published theme is missing or disabled', () => {
    const themes = [
      {
        id: 'school',
        name: 'School',
        isEnabled: true,
        sortOrder: 0,
        tokens: {
          accent: '#3157A4',
          background: '#FFFFFF',
          surface: '#F8FAFC',
          primaryText: '#0F172A',
          secondaryText: '#475569',
          border: '#CBD5E1',
          success: '#15803D',
          warning: '#B45309',
          error: '#B91C1C',
        },
      },
    ];
    expect(resolveTheme('school', themes, false)).toEqual(themes[0]);
    expect(resolveTheme('missing', themes, true)).toBe('dark');
    expect(resolveTheme('system', themes, false)).toBe('light');
  });

  it('resolves editable published presets ahead of their built-in defaults', () => {
    const editableLight = {
      id: 'school-light',
      presetKey: 'light' as const,
      name: 'Ocean Light',
      isEnabled: true,
      sortOrder: 0,
      tokens: {
        accent: '#3157A4',
        background: '#FAFAFA',
        surface: '#FFFFFF',
        primaryText: '#111111',
        secondaryText: '#444444',
        border: '#CCCCCC',
        success: '#008000',
        warning: '#AA6600',
        error: '#CC0000',
      },
    };
    expect(resolveTheme('light', [editableLight], false)).toEqual(editableLight);
    expect(resolveTheme('system', [editableLight], false)).toEqual(editableLight);
    expect(resolveTheme('system', [editableLight], true)).toBe('dark');
  });

  it('derives readable personalization tokens for light, dark, and saturated colors', () => {
    for (const background of ['#FFFFFF', '#07101D', '#FF2D55', '#00A878']) {
      const tokens = deriveAdaptiveAppearance(background, '#0878F9');
      expect(contrastRatio(tokens.primaryText, tokens.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tokens.accentStrong, tokens.background)).toBeGreaterThanOrEqual(3);
    }

    expect(deriveAdaptiveAppearance('not-a-color', 'also-invalid')).toMatchObject({
      background: '#F6F8FC',
      accent: expect.stringMatching(/^#[0-9A-F]{6}$/),
    });
  });

  it('migrates personalization without changing existing class names', () => {
    const migrated = migrateUserSettings({
      schemaVersion: 2,
      theme: 'dark',
      timeFormat: '24h',
      showSeconds: false,
      reducedMotion: true,
      defaultTab: 'schedule',
      focusMode: true,
      autoRefresh: false,
      notifications: DEFAULT_USER_SETTINGS.notifications,
      personalPeriodNames: { ...DEFAULT_USER_SETTINGS.personalPeriodNames, '2': 'World History' },
      accentColor: '#ff2d55',
      backgroundColor: '#04152f',
      backgroundImageEnabled: true,
    });

    expect(migrated).toMatchObject({
      schemaVersion: 6,
      theme: 'dark',
      visualStyle: 'neo',
      accentColor: '#FF2D55',
      backgroundColor: '#04152F',
      backgroundImageEnabled: true,
      personalPeriodNames: { '2': 'World History' },
    });
  });

  it('preserves an explicit Basic style while making Neo the migration default', () => {
    expect(migrateUserSettings({ ...DEFAULT_USER_SETTINGS, visualStyle: 'basic' })).toMatchObject({
      schemaVersion: 6,
      visualStyle: 'basic',
    });
    expect(
      migrateUserSettings({
        ...DEFAULT_USER_SETTINGS,
        schemaVersion: 3,
        visualStyle: undefined,
      }),
    ).toMatchObject({
      schemaVersion: 6,
      visualStyle: 'neo',
    });
  });
});
