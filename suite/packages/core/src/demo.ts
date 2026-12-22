import type {
  DayMarker,
  PublishedWeek,
  ScheduleBlock,
  ScheduleBlockType,
  ScheduleDay,
  ScheduleTemplate,
} from './contracts';
import { addDaysToIsoDate, getWeekStartForDate } from './date-time';

export type LegacyScheduleTuple = readonly [name: string, startTime: string, endTime: string];

const A: readonly LegacyScheduleTuple[] = [
  ['Period 1P', '09:00', '09:40'],
  ['Period 2P', '09:45', '10:25'],
  ['Period 3P', '10:30', '11:10'],
  ['Lunch', '11:15', '11:45'],
  ['Period 4P', '11:50', '12:30'],
  ['Period 5P', '12:35', '13:15'],
  ['Period 6P', '13:20', '14:00'],
  ['Period 7P', '14:05', '14:45'],
];
const B: readonly LegacyScheduleTuple[] = [
  ['Period 3P', '09:00', '10:00'],
  ['Period 2P', '10:05', '11:05'],
  ['Lunch', '11:10', '11:40'],
  ['Period 1P', '11:45', '12:45'],
  ['Studio', '12:50', '13:50'],
];
const C: readonly LegacyScheduleTuple[] = [
  ['Period 6P', '09:00', '10:00'],
  ['Period 5P', '10:05', '11:05'],
  ['Lunch', '11:10', '11:40'],
  ['Period 4P', '11:45', '12:45'],
  ['Period 7P', '12:50', '13:50'],
];
const P: readonly LegacyScheduleTuple[] = [
  ['Period 1P', '09:00', '10:00'],
  ['Workshop', '10:05', '11:05'],
  ['Lunch', '11:10', '11:40'],
  ['Project Expo', '11:45', '12:45'],
];
const V: readonly LegacyScheduleTuple[] = [
  ['Period 1P', '09:00', '10:00'],
  ['Period 2P', '10:05', '11:05'],
  ['Break', '11:10', '12:10'],
];
const E: readonly LegacyScheduleTuple[] = [
  ['Assessment 1', '09:00', '10:00'],
  ['Break', '10:05', '11:05'],
  ['Assessment 2', '11:10', '12:10'],
];
const I: readonly LegacyScheduleTuple[] = [
  ['Orientation', '09:00', '10:00'],
  ['Lunch', '10:05', '10:35'],
  ['Studio', '10:40', '11:40'],
];
const Z: readonly LegacyScheduleTuple[] = [['Field trip', '09:00', '13:00']];
const MS_A: readonly LegacyScheduleTuple[] = [
  ['Period 1P', '09:15', '09:55'],
  ['Period 2P', '10:00', '10:40'],
  ['Period 3P', '10:45', '11:25'],
  ['Lunch', '11:30', '12:00'],
  ['Period 4P', '12:05', '12:45'],
  ['Period 5P', '12:50', '13:30'],
  ['Period 6P', '13:35', '14:15'],
  ['Period 7P', '14:20', '15:00'],
];
const MS_B: readonly LegacyScheduleTuple[] = [
  ['Period 3P', '09:15', '10:15'],
  ['Period 2P', '10:20', '11:20'],
  ['Lunch', '11:25', '11:55'],
  ['Period 1P', '12:00', '13:00'],
  ['Studio', '13:05', '14:05'],
];
const MS_C: readonly LegacyScheduleTuple[] = [
  ['Period 6P', '09:15', '10:15'],
  ['Period 5P', '10:20', '11:20'],
  ['Lunch', '11:25', '11:55'],
  ['Period 4P', '12:00', '13:00'],
  ['Period 7P', '13:05', '14:05'],
];
const MS_P: readonly LegacyScheduleTuple[] = [
  ['Period 1P', '09:15', '10:15'],
  ['Workshop', '10:20', '11:20'],
  ['Lunch', '11:25', '11:55'],
  ['Project Expo', '12:00', '13:00'],
];
const NO_SCHOOL: readonly LegacyScheduleTuple[] = [];

export const DEMO_MS_SCHEDULES = { A: MS_A, B: MS_B, C: MS_C, P: MS_P } as const satisfies Record<
  string,
  readonly LegacyScheduleTuple[]
>;

/**
 * Upper School name for an older combined label such as "Lunch US / Period 7 MS" or
 * "Period 5 US/MS Lunch (end 13:00)"; null when the label is not a combined US/MS label.
 */
export function upperSchoolLabel(name: string): string | null {
  if (!/\bUS\b/.test(name) || !/\bMS\b/.test(name)) return null;
  const withoutNote = name.replace(/\(.*?\)/g, '').trim();
  const shared = /^(.*?)\s*US\/MS\b/.exec(withoutNote)?.[1]?.trim();
  if (shared) return shared;
  const usPart = withoutNote.split('/').find((part) => /\bUS\b/.test(part));
  return (
    usPart
      ?.replace(/\bUS\b/, '')
      .replace(/\s+/g, ' ')
      .trim() || null
  );
}

/** Synthetic schedules for imports and previews. */
export const DEMO_LEGACY_SCHEDULES = {
  A,
  B,
  C,
  P,
  V,
  E,
  I,
  Z,
  NoSchool: NO_SCHOOL,
} as const satisfies Record<string, readonly LegacyScheduleTuple[]>;

export const classifyLegacyBlock = (name: string): ScheduleBlockType => {
  if (name === 'Advisory') return 'advisory';
  if (name === 'Break') return 'break';
  if (name === 'Lunch') return 'lunch';
  if (/^Period \dP$/.test(name)) return 'class';
  return 'special';
};

export const toBlocks = (
  sourceKey: string,
  tuples: readonly LegacyScheduleTuple[],
): ScheduleBlock[] =>
  tuples.map(([name, startTime, endTime], index) => {
    const periodMatch = /^Period (\dP)$/.exec(name);
    const common = {
      id: `legacy-bellframe:block:${sourceKey}:${(index + 1).toString().padStart(2, '0')}`,
      name,
      type: classifyLegacyBlock(name),
      startTime,
      endTime,
      sortOrder: (index + 1) * 10,
    } as const;
    return periodMatch?.[1] ? { ...common, period: periodMatch[1] } : common;
  });

export const DEMO_DAY_MARKERS = {
  A: {
    id: 'demo-marker-a',
    code: 'A',
    name: 'A Day',
    color: '#3157A4',
    description: 'Regular A schedule',
    isSchoolDay: true,
    isActive: true,
  },
  B: {
    id: 'demo-marker-b',
    code: 'B',
    name: 'B Day',
    color: '#0F766E',
    description: 'Regular B schedule',
    isSchoolDay: true,
    isActive: true,
  },
  C: {
    id: 'demo-marker-c',
    code: 'C',
    name: 'C Day',
    color: '#7C3AED',
    description: 'Regular C schedule',
    isSchoolDay: true,
    isActive: true,
  },
  P: {
    id: 'demo-marker-p',
    code: 'P',
    name: 'P Day',
    color: '#B45309',
    description: 'Sample schedule for editing and preview.',
    isSchoolDay: true,
    isActive: true,
  },
  V: {
    id: 'demo-marker-v',
    code: 'V',
    name: 'V Day',
    color: '#0369A1',
    description: 'Sample schedule for editing and preview.',
    isSchoolDay: true,
    isActive: true,
  },
  E: {
    id: 'demo-marker-e',
    code: 'E',
    name: 'E Day',
    color: '#A21CAF',
    description: 'Sample schedule for editing and preview.',
    isSchoolDay: true,
    isActive: true,
  },
  I: {
    id: 'demo-marker-i',
    code: 'I',
    name: 'I Day',
    color: '#475569',
    description: 'Sample schedule for editing and preview.',
    isSchoolDay: true,
    isActive: true,
  },
  Z: {
    id: 'demo-marker-z',
    code: 'Z',
    name: 'Z Day',
    color: '#B91C1C',
    description: 'Sample schedule for editing and preview.',
    isSchoolDay: true,
    isActive: true,
  },
  N: {
    id: 'demo-marker-no-school',
    code: 'N',
    name: 'No School',
    color: '#64748B',
    description: 'No classes are scheduled',
    isSchoolDay: false,
    isActive: true,
  },
  EARLY: {
    id: 'demo-marker-early',
    code: 'Early',
    name: 'Early Dismissal',
    color: '#B45309',
    isSchoolDay: true,
    isActive: true,
  },
  ASSEMBLY: {
    id: 'demo-marker-assembly',
    code: 'Assembly',
    name: 'Assembly Day',
    color: '#0369A1',
    isSchoolDay: true,
    isActive: true,
  },
  DELAYED: {
    id: 'demo-marker-delayed',
    code: 'Delayed',
    name: 'Delayed Opening',
    color: '#A21CAF',
    isSchoolDay: true,
    isActive: true,
  },
  EXAM: {
    id: 'demo-marker-exam',
    code: 'Exam',
    name: 'Exam Schedule',
    color: '#B91C1C',
    isSchoolDay: true,
    isActive: true,
  },
} as const satisfies Record<string, DayMarker>;

const aBlocks = toBlocks('A', A);
const bBlocks = toBlocks('B', B);
const cBlocks = toBlocks('C', C);
const pBlocks = toBlocks('P', P);
const vBlocks = toBlocks('V', V);
const eBlocks = toBlocks('E', E);
const iBlocks = toBlocks('I', I);
const zBlocks = toBlocks('Z', Z);
const msABlocks = toBlocks('A-ms', MS_A);
const msBBlocks = toBlocks('B-ms', MS_B);
const msCBlocks = toBlocks('C-ms', MS_C);
const msPBlocks = toBlocks('P-ms', MS_P);

export const DEMO_SCHEDULE_TEMPLATES: readonly ScheduleTemplate[] = [
  {
    id: 'demo-template-a',
    name: 'A Schedule',
    markerId: DEMO_DAY_MARKERS.A.id,
    isActive: true,
    blocks: aBlocks,
    msBlocks: msABlocks,
  },
  {
    id: 'demo-template-b',
    name: 'B Schedule',
    markerId: DEMO_DAY_MARKERS.B.id,
    isActive: true,
    blocks: bBlocks,
    msBlocks: msBBlocks,
  },
  {
    id: 'demo-template-c',
    name: 'C Schedule',
    markerId: DEMO_DAY_MARKERS.C.id,
    isActive: true,
    blocks: cBlocks,
    msBlocks: msCBlocks,
  },
  {
    id: 'demo-template-p',
    name: 'P Schedule',
    description: 'Sample schedule for editing and preview.',
    markerId: DEMO_DAY_MARKERS.P.id,
    isActive: true,
    blocks: pBlocks,
    msBlocks: msPBlocks,
  },
  {
    id: 'demo-template-v',
    name: 'V Schedule',
    description: 'Sample schedule for editing and preview.',
    markerId: DEMO_DAY_MARKERS.V.id,
    isActive: true,
    blocks: vBlocks,
  },
  {
    id: 'demo-template-e',
    name: 'E Schedule',
    description: 'Sample schedule for editing and preview.',
    markerId: DEMO_DAY_MARKERS.E.id,
    isActive: true,
    blocks: eBlocks,
  },
  {
    id: 'demo-template-i',
    name: 'I Schedule',
    description: 'Sample schedule for editing and preview.',
    markerId: DEMO_DAY_MARKERS.I.id,
    isActive: true,
    blocks: iBlocks,
  },
  {
    id: 'demo-template-z',
    name: 'Z Schedule',
    description: 'Sample schedule for editing and preview.',
    markerId: DEMO_DAY_MARKERS.Z.id,
    isActive: true,
    blocks: zBlocks,
  },
];

/** NoSchool is an exact empty source definition and intentionally has no template. */
export const DEMO_NO_SCHOOL_SOURCE = {
  sourceKey: 'NoSchool',
  marker: DEMO_DAY_MARKERS.N,
  blocks: DEMO_LEGACY_SCHEDULES.NoSchool,
} as const;

const createDay = (
  date: string,
  marker: DayMarker,
  blocks: ScheduleBlock[],
  templateId?: string,
  msBlocks?: ScheduleBlock[],
): ScheduleDay => ({
  date,
  marker,
  blocks,
  ...(msBlocks === undefined ? {} : { msBlocks }),
  ...(templateId === undefined ? {} : { templateId }),
});

export function createDemoPublishedWeek(weekStart = '2026-08-17'): PublishedWeek {
  const monday = getWeekStartForDate(weekStart);
  return {
    schemaVersion: 1,
    version: `demo-${monday}-v1`,
    school: { name: 'Example Academy', timezone: 'America/New_York' },
    weekStart: monday,
    days: [
      createDay(
        addDaysToIsoDate(monday, 0),
        DEMO_DAY_MARKERS.A,
        aBlocks,
        'demo-template-a',
        msABlocks,
      ),
      createDay(
        addDaysToIsoDate(monday, 1),
        DEMO_DAY_MARKERS.A,
        aBlocks,
        'demo-template-a',
        msABlocks,
      ),
      createDay(
        addDaysToIsoDate(monday, 2),
        DEMO_DAY_MARKERS.B,
        bBlocks,
        'demo-template-b',
        msBBlocks,
      ),
      createDay(
        addDaysToIsoDate(monday, 3),
        DEMO_DAY_MARKERS.C,
        cBlocks,
        'demo-template-c',
        msCBlocks,
      ),
      createDay(
        addDaysToIsoDate(monday, 4),
        DEMO_DAY_MARKERS.A,
        aBlocks,
        'demo-template-a',
        msABlocks,
      ),
      {
        date: addDaysToIsoDate(monday, 5),
        marker: DEMO_DAY_MARKERS.N,
        blocks: [],
        noSchoolReason: 'Weekend',
      },
      {
        date: addDaysToIsoDate(monday, 6),
        marker: DEMO_DAY_MARKERS.N,
        blocks: [],
        noSchoolReason: 'Weekend',
      },
    ],
    quickLinks: [
      {
        id: 'demo-house-indigo',
        label: 'Indigo',
        url: 'https://www.school.example/house-points/indigo',
        icon: 'house:indigo',
        sortOrder: 45,
        isEnabled: true,
      },
      {
        id: 'demo-house-azure',
        label: 'Azure',
        url: 'https://www.school.example/house-points/azure',
        icon: 'house:azure',
        sortOrder: 35,
        isEnabled: true,
      },
      {
        id: 'demo-house-rose',
        label: 'Rose',
        url: 'https://www.school.example/house-points/rose',
        icon: 'house:rose',
        sortOrder: 45,
        isEnabled: true,
      },
      {
        id: 'demo-house-amber',
        label: 'Amber',
        url: 'https://www.school.example/house-points/amber',
        icon: 'house:amber',
        sortOrder: 25,
        isEnabled: true,
      },
      {
        id: 'demo-house-jade',
        label: 'Jade',
        url: 'https://www.school.example/house-points/jade',
        icon: 'house:jade',
        sortOrder: 15,
        isEnabled: true,
      },
      {
        id: 'demo-house-ruby',
        label: 'Ruby',
        url: 'https://www.school.example/house-points/ruby',
        icon: 'house:ruby',
        sortOrder: 55,
        isEnabled: true,
      },
    ],
    themes: [],
    publishedAt: '2026-08-14T18:30:00.000Z',
  };
}

export const DEMO_PUBLISHED_WEEK = createDemoPublishedWeek();

const specialDate = '2026-08-24';
export const DEMO_SPECIAL_STATE_DAYS = {
  earlyDismissal: {
    date: specialDate,
    marker: DEMO_DAY_MARKERS.EARLY,
    blocks: vBlocks,
    note: 'Demo-only early-dismissal preview using the short schedule.',
  },
  assembly: {
    date: addDaysToIsoDate(specialDate, 1),
    marker: DEMO_DAY_MARKERS.ASSEMBLY,
    blocks: [
      {
        id: 'special-class-1',
        name: 'Period 1P',
        period: '1P',
        type: 'class',
        startTime: '08:00',
        endTime: '09:10',
        sortOrder: 10,
      },
      {
        id: 'special-passing-1',
        name: 'Passing Period',
        type: 'passing',
        startTime: '09:10',
        endTime: '09:15',
        sortOrder: 20,
      },
      {
        id: 'special-assembly-1',
        name: 'School Assembly',
        type: 'assembly',
        startTime: '09:15',
        endTime: '10:00',
        sortOrder: 30,
      },
      {
        id: 'special-lunch-1',
        name: 'Lunch',
        type: 'lunch',
        startTime: '12:00',
        endTime: '12:40',
        sortOrder: 40,
      },
    ],
    note: 'Sample assembly day.',
  },
  delayedOpening: {
    date: addDaysToIsoDate(specialDate, 2),
    marker: DEMO_DAY_MARKERS.DELAYED,
    blocks: [
      {
        id: 'delayed-advisory',
        name: 'Advisory',
        type: 'advisory',
        startTime: '10:00',
        endTime: '10:10',
        sortOrder: 10,
      },
      {
        id: 'delayed-class',
        name: 'Period 1P',
        period: '1P',
        type: 'class',
        startTime: '10:15',
        endTime: '11:05',
        sortOrder: 20,
      },
    ],
  },
  exam: {
    date: addDaysToIsoDate(specialDate, 3),
    marker: DEMO_DAY_MARKERS.EXAM,
    blocks: [
      {
        id: 'exam-1',
        name: 'Exam Session 1',
        type: 'exam',
        startTime: '08:45',
        endTime: '10:14',
        sortOrder: 10,
      },
      {
        id: 'exam-break',
        name: 'Break',
        type: 'break',
        startTime: '10:15',
        endTime: '10:45',
        sortOrder: 20,
      },
      {
        id: 'exam-2',
        name: 'Exam Session 2',
        type: 'exam',
        startTime: '10:46',
        endTime: '12:15',
        sortOrder: 30,
      },
    ],
    note: 'Demo-only exam preview based on legacy E times; E itself is not reclassified.',
  },
  noSchool: {
    date: addDaysToIsoDate(specialDate, 4),
    marker: DEMO_DAY_MARKERS.N,
    blocks: [],
    noSchoolReason: 'Professional development day',
  },
} as const satisfies Record<string, ScheduleDay>;

/** Neutral previews of the non-rotating legacy source keys. */
export const DEMO_LEGACY_STATE_DAYS = {
  P: createDay('2026-08-31', DEMO_DAY_MARKERS.P, pBlocks, 'demo-template-p', msPBlocks),
  V: createDay('2026-09-01', DEMO_DAY_MARKERS.V, vBlocks, 'demo-template-v'),
  E: createDay('2026-09-02', DEMO_DAY_MARKERS.E, eBlocks, 'demo-template-e'),
  I: createDay('2026-09-03', DEMO_DAY_MARKERS.I, iBlocks, 'demo-template-i'),
  Z: createDay('2026-09-04', DEMO_DAY_MARKERS.Z, zBlocks, 'demo-template-z'),
  NoSchool: {
    date: '2026-09-05',
    marker: DEMO_DAY_MARKERS.N,
    blocks: [],
    noSchoolReason: 'Legacy NoSchool source definition',
  },
} as const satisfies Record<string, ScheduleDay>;
