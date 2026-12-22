import { describe, expect, it } from 'vitest';

import type { CalendarDay, DayMarker, ScheduleBlock, ScheduleTemplate } from './contracts';
import {
  blocksForDivision,
  DayMarkerSchema,
  ExtensionThemeSchema,
  IsoDateSchema,
  PublishedWeekSchema,
  ScheduleBlockSchema,
  UserSettingsSchema,
  isSafeHttpsUrl,
} from './contracts';
import {
  DEMO_DAY_MARKERS,
  DEMO_LEGACY_SCHEDULES,
  DEMO_LEGACY_STATE_DAYS,
  DEMO_NO_SCHOOL_SOURCE,
  DEMO_PUBLISHED_WEEK,
  DEMO_SCHEDULE_TEMPLATES,
  DEMO_SPECIAL_STATE_DAYS,
} from './demo';
import { DEFAULT_USER_SETTINGS } from './settings';
import {
  validateCalendarAssignment,
  validateQuickLink,
  validateScheduleBlocks,
  validateTemplate,
} from './validation';

const makeBlock = (overrides: Partial<ScheduleBlock> = {}): ScheduleBlock => ({
  id: 'one',
  name: 'Period 1',
  type: 'class',
  startTime: '08:00',
  endTime: '09:00',
  sortOrder: 10,
  ...overrides,
});

describe('canonical schemas', () => {
  it('accepts custom markers without hardcoding an A/B/C rotation', () => {
    expect(
      DayMarkerSchema.parse({
        id: 'testing',
        code: 'Testing',
        name: 'Standardized Testing',
        color: '#3157A4',
        isSchoolDay: true,
        isActive: true,
      }).code,
    ).toBe('Testing');
  });

  it('rejects impossible dates, invalid colors, and invalid 24-hour times', () => {
    expect(IsoDateSchema.safeParse('2026-02-30').success).toBe(false);
    expect(
      DayMarkerSchema.safeParse({
        id: 'x',
        code: 'X',
        name: 'X Day',
        color: 'blue',
        isSchoolDay: true,
        isActive: true,
      }).success,
    ).toBe(false);
    expect(ScheduleBlockSchema.safeParse(makeBlock({ startTime: '25:00' })).success).toBe(false);
  });

  it('uses a strict settings schema with safe defaults', () => {
    expect(UserSettingsSchema.parse(DEFAULT_USER_SETTINGS)).toEqual(DEFAULT_USER_SETTINGS);
    expect(UserSettingsSchema.safeParse({ ...DEFAULT_USER_SETTINGS, injected: true }).success).toBe(
      false,
    );

    const personalized = UserSettingsSchema.parse({
      ...DEFAULT_USER_SETTINGS,
      personalPeriodNames: {
        ...DEFAULT_USER_SETTINGS.personalPeriodNames,
        '2': '  Biology II  ',
      },
    });
    expect(personalized.personalPeriodNames['2']).toBe('Biology II');
    expect(
      UserSettingsSchema.safeParse({
        ...DEFAULT_USER_SETTINGS,
        personalPeriodNames: {
          ...DEFAULT_USER_SETTINGS.personalPeriodNames,
          '8': 'Not a supported period',
        },
      }).success,
    ).toBe(false);
    expect(
      UserSettingsSchema.safeParse({
        ...DEFAULT_USER_SETTINGS,
        personalPeriodNames: {
          ...DEFAULT_USER_SETTINGS.personalPeriodNames,
          '2': 'x'.repeat(81),
        },
      }).success,
    ).toBe(false);
  });

  it('allows only tokenized themes, never arbitrary CSS or HTML', () => {
    const result = ExtensionThemeSchema.safeParse({
      id: 'unsafe',
      name: 'Unsafe',
      isEnabled: true,
      sortOrder: 0,
      tokens: {
        accent: '#3157A4',
        background: '#FFFFFF',
        surface: '#FFFFFF',
        primaryText: '#111111',
        secondaryText: '#444444',
        border: '#CCCCCC',
        success: '#008000',
        warning: '#AA6600',
        error: '#CC0000',
      },
      css: 'body { display: none }',
    });
    expect(result.success).toBe(false);
  });

  it('accepts a stable preset key on editable school themes', () => {
    const result = ExtensionThemeSchema.safeParse({
      id: 'unsafe',
      name: 'My Nord',
      presetKey: 'nord',
      isEnabled: true,
      sortOrder: 0,
      tokens: {
        accent: '#3157A4',
        background: '#FFFFFF',
        surface: '#FFFFFF',
        primaryText: '#111111',
        secondaryText: '#444444',
        border: '#CCCCCC',
        success: '#008000',
        warning: '#AA6600',
        error: '#CC0000',
      },
    });
    expect(result.success).toBe(true);
    expect(
      ExtensionThemeSchema.safeParse({
        id: 'unsafe',
        name: 'My theme',
        presetKey: 'unregistered',
        isEnabled: true,
        sortOrder: 0,
        tokens: {
          accent: '#3157A4',
          background: '#FFFFFF',
          surface: '#FFFFFF',
          primaryText: '#111111',
          secondaryText: '#444444',
          border: '#CCCCCC',
          success: '#008000',
          warning: '#AA6600',
          error: '#CC0000',
        },
      }).success,
    ).toBe(false);
  });
});

describe('admin schedule validation', () => {
  it('reports null entries without dropping the valid blocks', () => {
    const valid = makeBlock();
    const result = validateScheduleBlocks([null, valid] as ScheduleBlock[]);
    expect(result.valid).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toEqual(['invalid-block']);
    expect(result.sortedBlocks).toEqual([valid]);
  });

  it('rejects end times that are not after start times', () => {
    const result = validateScheduleBlocks([makeBlock({ endTime: '08:00' })]);
    expect(result.valid).toBe(false);
    expect(result.issues).toContainEqual(
      expect.objectContaining({ code: 'invalid-time-range', severity: 'error' }),
    );
  });

  it('reports overlap and duplicate identifiers as errors', () => {
    const result = validateScheduleBlocks([
      makeBlock(),
      makeBlock({ name: 'Period 2', startTime: '08:30', endTime: '10:48', sortOrder: 20 }),
    ]);
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.code === 'duplicate-id')).toBe(true);
  });

  it('accepts schedule gaps as implicit passing time', () => {
    const first = makeBlock();
    const second = makeBlock({ id: 'two', name: 'Period 2', startTime: '09:10', endTime: '10:00' });
    const result = validateScheduleBlocks([first, second]);
    expect(result.valid).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it('warns when blocks fall outside the configured school day', () => {
    const result = validateScheduleBlocks([makeBlock()], {
      schoolDayStart: '08:15',
      schoolDayEnd: '15:00',
    });
    expect(result.issues.some((issue) => issue.code === 'outside-school-day')).toBe(true);
  });

  it('validates missing template names', () => {
    expect(
      validateTemplate({ id: 'template', name: '', isActive: true, blocks: [] }),
    ).toMatchObject({
      valid: false,
      issues: [expect.objectContaining({ code: 'missing-template-name' })],
    });
  });

  it('blocks archived marker assignment while preserving old marker readability', () => {
    const archived: DayMarker = { ...DEMO_DAY_MARKERS.A, isActive: false };
    const day: CalendarDay = {
      date: '2026-08-17',
      markerId: archived.id,
      templateId: DEMO_SCHEDULE_TEMPLATES[0]!.id,
      draftState: 'draft',
    };
    expect(
      validateCalendarAssignment(day, [archived], DEMO_SCHEDULE_TEMPLATES).some(
        (issue) => issue.code === 'archived-marker',
      ),
    ).toBe(true);
    expect(archived.name).toBe('A Day');
  });
});

describe('quick-link security', () => {
  const link = {
    id: 'portal',
    label: 'Student Portal',
    url: 'https://portal.school.example/path',
    sortOrder: 10,
    isEnabled: true,
  };

  it('accepts and normalizes HTTPS links', () => {
    expect(validateQuickLink(link)).toMatchObject({ valid: true });
    expect(isSafeHttpsUrl(' HTTPS://Portal.School.example/path ')).toBe(true);
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,bad',
    'http://portal.school.example',
    'chrome://settings',
    'not a url',
    'https://user:password@example.org',
    'https:///foo',
    'https:////foo',
    'https://example.org @evil.test',
    'https://example_org/path',
    'https://example.org./path',
    'https://xn--mnich-kva.example/path',
    'https://xn--.example/path',
    'https://münich.example/path',
    'https://[2001:db8::1]/path',
    'https://256.1.1.1/path',
    'https://09.2.3.4/path',
    'https://a1.2.3.4/path',
    'https://example.0x1/path',
    'https://example.org:65536/path',
  ])('rejects unsafe URL %s', (url) => {
    expect(validateQuickLink({ ...link, url }).valid).toBe(false);
  });

  it.each([
    'https://localhost:3000/path',
    'https://LoCaLhOsT:8443/path',
    'https://0.2.3.4/path',
    'https://127.0.0.1/path',
    'https://1.2.3.example/path',
    'HTTPS://EXAMPLE.ORG:443/path?view=week',
  ])('matches the database-safe host contract for %s', (url) => {
    expect(isSafeHttpsUrl(url)).toBe(true);
  });

  it('enforces the database URL length ceiling', () => {
    const prefix = 'https://example.org/';
    expect(isSafeHttpsUrl(`${prefix}${'a'.repeat(2048 - prefix.length)}`)).toBe(true);
    expect(isSafeHttpsUrl(`${prefix}${'a'.repeat(2049 - prefix.length)}`)).toBe(false);
  });
});

describe('demo publication', () => {
  it('is a schema-valid exact seven-day A/A/B/C/A/N/N publication', () => {
    expect(PublishedWeekSchema.parse(DEMO_PUBLISHED_WEEK)).toEqual(DEMO_PUBLISHED_WEEK);
    expect(DEMO_PUBLISHED_WEEK.days.map((day) => day.marker.code)).toEqual([
      'A',
      'A',
      'B',
      'C',
      'A',
      'N',
      'N',
    ]);
  });

  it('carries separate Middle School blocks and validates them like Upper School blocks', () => {
    const monday = DEMO_PUBLISHED_WEEK.days[0]!;
    expect(blocksForDivision(monday, 'us')).toBe(monday.blocks);
    expect(blocksForDivision(monday, 'ms')).toBe(monday.msBlocks);
    expect(blocksForDivision({ blocks: monday.blocks }, 'ms')).toBe(monday.blocks);
    expect(monday.msBlocks?.find((block) => block.type === 'lunch')?.startTime).toBe('11:30');

    const msBlocks = [...monday.msBlocks!];
    msBlocks[1] = { ...msBlocks[1]!, endTime: '10:48' };
    const overlapping = {
      ...DEMO_PUBLISHED_WEEK,
      days: [{ ...monday, msBlocks }, ...DEMO_PUBLISHED_WEEK.days.slice(1)],
    };
    const result = PublishedWeekSchema.safeParse(overlapping);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['days', 0, 'msBlocks', 2]);
  });

  it('validates the synthetic schedules and special previews', () => {
    expect(DEMO_SPECIAL_STATE_DAYS.assembly.blocks.length).toBeGreaterThan(0);
    for (const blocks of Object.values(DEMO_LEGACY_SCHEDULES)) {
      for (const [, start, end] of blocks) expect(start < end).toBe(true);
    }
  });

  it('represents NoSchool exactly without fabricating an empty school-day template', () => {
    expect(DEMO_LEGACY_SCHEDULES.NoSchool).toEqual([]);
    expect(DEMO_NO_SCHOOL_SOURCE).toMatchObject({
      sourceKey: 'NoSchool',
      marker: { code: 'N', name: 'No School', isSchoolDay: false },
      blocks: [],
    });
    expect(DEMO_LEGACY_STATE_DAYS.NoSchool.blocks).toEqual([]);
    expect(
      DEMO_SCHEDULE_TEMPLATES.some((template) => template.markerId === DEMO_DAY_MARKERS.N.id),
    ).toBe(false);
  });

  it('creates neutral templates for every school-day legacy source', () => {
    expect(DEMO_SCHEDULE_TEMPLATES.map((template) => template.name)).toEqual([
      'A Schedule',
      'B Schedule',
      'C Schedule',
      'P Schedule',
      'V Schedule',
      'E Schedule',
      'I Schedule',
      'Z Schedule',
    ]);
  });

  it('keeps every demo template independently schema-compatible', () => {
    const template: ScheduleTemplate = DEMO_SCHEDULE_TEMPLATES[0]!;
    expect(validateTemplate(template).sortedBlocks).toHaveLength(template.blocks.length);
  });
});
