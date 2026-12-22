import { z } from 'zod';

import {
  CURRENT_SCHEMA_VERSION,
  CURRENT_USER_SETTINGS_SCHEMA_VERSION,
  MAX_PERSONAL_PERIOD_NAME_LENGTH,
  PERSONAL_PERIODS,
  SCHOOL_NAME,
  SCHOOL_TIMEZONE,
} from './constants';

const isRealIsoDate = (value: string): boolean => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText] = match;
  const date = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)));
  return (
    date.getUTCFullYear() === Number(yearText) &&
    date.getUTCMonth() + 1 === Number(monthText) &&
    date.getUTCDate() === Number(dayText)
  );
};

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected a date in YYYY-MM-DD format')
  .refine(isRealIsoDate, 'Expected a real calendar date');

export const TimeOfDaySchema = z
  .string()
  .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Expected a time in 24-hour HH:mm format');

export const IsoDateTimeSchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return false;
  return Number.isFinite(Date.parse(value));
}, 'Expected an ISO 8601 date-time');

export const HexColorSchema = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, 'Expected a six-digit hexadecimal color');

export const EntityIdSchema = z.string().trim().min(1).max(160);

export const DayMarkerSchema = z
  .object({
    id: EntityIdSchema,
    code: z.string().trim().min(1).max(24),
    name: z.string().trim().min(1).max(120),
    color: HexColorSchema,
    description: z.string().trim().max(500).optional(),
    isSchoolDay: z.boolean(),
    isActive: z.boolean().default(true),
  })
  .strict();
export type DayMarker = z.infer<typeof DayMarkerSchema>;

export const ScheduleBlockTypeSchema = z.enum([
  'class',
  'passing',
  'lunch',
  'advisory',
  'assembly',
  'exam',
  'break',
  'special',
]);
export type ScheduleBlockType = z.infer<typeof ScheduleBlockTypeSchema>;

export const ScheduleBlockSchema = z
  .object({
    id: EntityIdSchema,
    name: z.string().trim().min(1).max(240),
    period: z.string().trim().min(1).max(40).optional(),
    courseLabel: z.string().trim().min(1).max(240).optional(),
    type: ScheduleBlockTypeSchema,
    startTime: TimeOfDaySchema,
    endTime: TimeOfDaySchema,
    room: z.string().trim().min(1).max(80).optional(),
    sortOrder: z.number().int().min(0).max(1_000_000),
  })
  .strict()
  .refine((block) => block.endTime > block.startTime, {
    message: 'Block end time must be after its start time',
    path: ['endTime'],
  });
export type ScheduleBlock = z.infer<typeof ScheduleBlockSchema>;

export const ScheduleTemplateSchema = z
  .object({
    id: EntityIdSchema,
    name: z.string().trim().min(1).max(160),
    description: z.string().trim().max(1000).optional(),
    markerId: EntityIdSchema.optional(),
    isActive: z.boolean().default(true),
    blocks: z.array(ScheduleBlockSchema).max(200),
    /** Middle School times; absent means Middle School follows `blocks`. */
    msBlocks: z.array(ScheduleBlockSchema).max(200).optional(),
  })
  .strict();
export type ScheduleTemplate = z.infer<typeof ScheduleTemplateSchema>;

export const DraftStateSchema = z.enum(['clean', 'draft', 'published']);
export type DraftState = z.infer<typeof DraftStateSchema>;

export const CalendarDaySchema = z
  .object({
    date: IsoDateSchema,
    markerId: EntityIdSchema,
    templateId: EntityIdSchema.optional(),
    overrideBlocks: z.array(ScheduleBlockSchema).max(200).optional(),
    note: z.string().trim().max(1000).optional(),
    noSchoolReason: z.string().trim().max(500).optional(),
    draftState: DraftStateSchema.default('draft'),
  })
  .strict();
export type CalendarDay = z.infer<typeof CalendarDaySchema>;

export const ScheduleDaySchema = z
  .object({
    date: IsoDateSchema,
    marker: DayMarkerSchema,
    blocks: z.array(ScheduleBlockSchema).max(200),
    msBlocks: z.array(ScheduleBlockSchema).max(200).optional(),
    templateId: EntityIdSchema.optional(),
    note: z.string().trim().max(1000).optional(),
    noSchoolReason: z.string().trim().max(500).optional(),
    isOverride: z.boolean().optional(),
  })
  .strict();
export type ScheduleDay = z.infer<typeof ScheduleDaySchema>;

export type Division = 'us' | 'ms';

/** Middle School uses its own blocks when published, otherwise the Upper School blocks. */
export const blocksForDivision = (
  day: Pick<ScheduleDay, 'blocks' | 'msBlocks'>,
  division: Division,
): ScheduleBlock[] => (division === 'ms' && day.msBlocks ? day.msBlocks : day.blocks);

/**
 * Validates the original URL spelling before WHATWG URL parsing can repair it.
 * Surrounding form whitespace is normalized, but whitespace or credentials
 * inside the URL are never accepted.
 */
export function isSafeHttpsUrl(value: string): boolean {
  const normalized = value.trim();
  if (Array.from(normalized).length > 2048 || /\s/.test(normalized)) return false;

  const authority = /^https:\/\/([^/?#]+)(?:[/?#][^\s]*)?$/i.exec(normalized)?.[1];
  if (!authority || authority.includes('@')) return false;

  let host = authority;
  const portMatch = /:([0-9]{1,5})$/.exec(authority);
  if (portMatch?.[1]) {
    if (Number(portMatch[1]) > 65_535) return false;
    host = authority.slice(0, -(portMatch[1].length + 1));
  } else if (authority.includes(':')) {
    return false;
  }

  if (host.toLowerCase() !== 'localhost') {
    if (host.length > 253) return false;
    const labels = host.split('.');
    const isValidLabel = (label: string) =>
      label.length >= 1 &&
      label.length <= 63 &&
      /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(label);
    if (!labels.every(isValidLabel)) return false;
    // PostgreSQL has no built-in WHATWG/Punycode parser. Keep the shared
    // contract deliberately ASCII-only rather than accepting labels that the
    // browser may reinterpret or reject.
    if (labels.some((label) => label.toLowerCase().startsWith('xn--'))) return false;

    if (/^[0-9.]+$/.test(host)) {
      if (labels.length !== 4) return false;
      if (!labels.every((label) => /^(?:0|[1-9][0-9]{0,2})$/.test(label) && Number(label) <= 255)) {
        return false;
      }
    } else {
      const finalLabel = labels.at(-1);
      if (finalLabel && /^(?:[0-9]+|0x[0-9a-f]*)$/i.test(finalLabel)) return false;
    }
  }

  try {
    const url = new URL(normalized);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export const SchoolQuickLinkSchema = z
  .object({
    id: EntityIdSchema,
    label: z.string().trim().min(1).max(100),
    url: z
      .string()
      .trim()
      .min(1)
      .refine(isSafeHttpsUrl, 'Expected a well-formed HTTPS URL without whitespace or credentials'),
    icon: z.string().trim().min(1).max(80).optional(),
    sortOrder: z.number().int().min(0).max(1_000_000),
    isEnabled: z.boolean(),
  })
  .strict();
export type SchoolQuickLink = z.infer<typeof SchoolQuickLinkSchema>;

export const ThemeTokensSchema = z
  .object({
    accent: HexColorSchema,
    background: HexColorSchema,
    surface: HexColorSchema,
    primaryText: HexColorSchema,
    secondaryText: HexColorSchema,
    border: HexColorSchema,
    success: HexColorSchema,
    warning: HexColorSchema,
    error: HexColorSchema,
  })
  .strict();
export type ThemeTokens = z.infer<typeof ThemeTokensSchema>;

export const ExtensionThemeSchema = z
  .object({
    id: EntityIdSchema,
    name: z.string().trim().min(1).max(100),
    presetKey: z.enum(['light', 'dark', 'nord', 'dracula', 'solarized-dark']).optional(),
    tokens: ThemeTokensSchema,
    isEnabled: z.boolean(),
    sortOrder: z.number().int().min(0).max(1_000_000).default(0),
  })
  .strict();
export type ExtensionTheme = z.infer<typeof ExtensionThemeSchema>;

export const SchoolIdentitySchema = z
  .object({
    name: z.string().trim().min(1).max(160).default(SCHOOL_NAME),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .refine((value) => {
        try {
          new Intl.DateTimeFormat('en', { timeZone: value }).format(new Date(0));
          return true;
        } catch {
          return false;
        }
      }, 'Expected a valid IANA timezone')
      .default(SCHOOL_TIMEZONE),
  })
  .strict();
export type SchoolIdentity = z.infer<typeof SchoolIdentitySchema>;

export const PublishedWeekSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    version: z.string().trim().min(1).max(200),
    school: SchoolIdentitySchema,
    weekStart: IsoDateSchema,
    days: z.array(ScheduleDaySchema).length(7),
    quickLinks: z.array(SchoolQuickLinkSchema).max(100),
    themes: z.array(ExtensionThemeSchema).max(30),
    publishedAt: IsoDateTimeSchema,
  })
  .strict()
  .superRefine((week, context) => {
    const [yearText, monthText, dayText] = week.weekStart.split('-');
    const start = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)));
    if (start.getUTCDay() !== 1) {
      context.addIssue({
        code: 'custom',
        path: ['weekStart'],
        message: 'Published week must start on Monday',
      });
    }

    week.days.forEach((day, dayIndex) => {
      const expected = new Date(start);
      expected.setUTCDate(expected.getUTCDate() + dayIndex);
      const expectedDate = `${expected.getUTCFullYear().toString().padStart(4, '0')}-${(
        expected.getUTCMonth() + 1
      )
        .toString()
        .padStart(2, '0')}-${expected.getUTCDate().toString().padStart(2, '0')}`;
      if (day.date !== expectedDate) {
        context.addIssue({
          code: 'custom',
          path: ['days', dayIndex, 'date'],
          message: `Expected exact published date ${expectedDate}`,
        });
      }
      if (!day.marker.isSchoolDay && (day.blocks.length > 0 || (day.msBlocks?.length ?? 0) > 0)) {
        context.addIssue({
          code: 'custom',
          path: ['days', dayIndex, 'blocks'],
          message: 'No-school dates cannot contain schedule blocks',
        });
      }

      const checkBlocks = (blocks: ScheduleBlock[], key: 'blocks' | 'msBlocks') => {
        const ids = new Set<string>();
        const signatures = new Set<string>();
        const chronological = [...blocks].sort(
          (left, right) =>
            left.startTime.localeCompare(right.startTime) ||
            left.endTime.localeCompare(right.endTime) ||
            left.id.localeCompare(right.id),
        );
        chronological.forEach((block, blockIndex) => {
          const sourceIndex = blocks.indexOf(block);
          const signature = `${block.name.trim().toLowerCase()}|${block.type}|${block.startTime}|${block.endTime}`;
          if (ids.has(block.id) || signatures.has(signature)) {
            context.addIssue({
              code: 'custom',
              path: ['days', dayIndex, key, sourceIndex],
              message: 'Published schedule contains a duplicate block',
            });
          }
          ids.add(block.id);
          signatures.add(signature);
          const previous = chronological[blockIndex - 1];
          if (previous && block.startTime < previous.endTime) {
            context.addIssue({
              code: 'custom',
              path: ['days', dayIndex, key, sourceIndex],
              message: 'Published schedule blocks cannot overlap',
            });
          }
        });
      };
      checkBlocks(day.blocks, 'blocks');
      if (day.msBlocks) checkBlocks(day.msBlocks, 'msBlocks');
    });
  });
export type PublishedWeek = z.infer<typeof PublishedWeekSchema>;

export const BellframeRoleSchema = z.enum(['student', 'staff', 'admin']);
export type BellframeRole = z.infer<typeof BellframeRoleSchema>;

export const AuthAccountSchema = z
  .object({
    subject: z.string().trim().min(1).max(255),
    email: z.string().trim().email().max(320),
    displayName: z.string().trim().min(1).max(200).optional(),
    pictureUrl: z.string().url().max(2048).optional(),
    role: BellframeRoleSchema,
    verifiedAt: z.number().int().nonnegative(),
  })
  .strict();
export type AuthAccount = z.infer<typeof AuthAccountSchema>;

export const AuthSessionSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    account: AuthAccountSchema,
    expiresAt: z.number().int().positive(),
    lastAuthenticatedAt: z.number().int().nonnegative(),
  })
  .strict();
export type AuthSession = z.infer<typeof AuthSessionSchema>;

export const AuthStatusSchema = z.enum([
  'checking',
  'signed-out',
  'signing-in',
  'authenticated',
  'forbidden',
  'error',
]);
export type AuthStatus = z.infer<typeof AuthStatusSchema>;

export const DefaultTabSchema = z.enum(['time', 'schedule', 'widgets', 'personalization']);
export type DefaultTab = z.infer<typeof DefaultTabSchema>;
export const TimeFormatSchema = z.enum(['12h', '24h']);
export type TimeFormat = z.infer<typeof TimeFormatSchema>;
export const VisualStyleSchema = z.enum(['neo', 'basic']);
export type VisualStyle = z.infer<typeof VisualStyleSchema>;

export const WidgetIdSchema = z.enum([
  'lightning-alert',
  'calculator',
  'grade-calculator',
  'focus-timer',
  'unit-converter',
  'house-points',
]);
export type WidgetId = z.infer<typeof WidgetIdSchema>;

export const WidgetLayoutSettingsSchema = z
  .object({
    drawerCollapsed: z.boolean(),
    pinned: z
      .array(WidgetIdSchema)
      .max(2)
      .refine((ids) => new Set(ids).size === ids.length, 'Pinned widgets must be unique'),
    splitRatio: z.number().min(0.35).max(0.65),
  })
  .strict();
export type WidgetLayoutSettings = z.infer<typeof WidgetLayoutSettingsSchema>;

export const NotificationSettingsSchema = z
  .object({
    enabled: z.boolean(),
    beforeBlockEndMinutes: z.number().int().min(0).max(60),
    passingPeriod: z.boolean(),
    upcomingBlockMinutes: z.number().int().min(0).max(60),
  })
  .strict();
export type NotificationSettings = z.infer<typeof NotificationSettingsSchema>;

export const PersonalPeriodSchema = z.enum(PERSONAL_PERIODS);
export type PersonalPeriod = z.infer<typeof PersonalPeriodSchema>;

export const PersonalPeriodNameSchema = z.string().trim().max(MAX_PERSONAL_PERIOD_NAME_LENGTH);

export const PersonalPeriodNamesSchema = z
  .object({
    '1': PersonalPeriodNameSchema,
    '2': PersonalPeriodNameSchema,
    '3': PersonalPeriodNameSchema,
    '4': PersonalPeriodNameSchema,
    '5': PersonalPeriodNameSchema,
    '6': PersonalPeriodNameSchema,
    '7': PersonalPeriodNameSchema,
  })
  .strict();
export type PersonalPeriodNames = z.infer<typeof PersonalPeriodNamesSchema>;

export const UserSettingsSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_USER_SETTINGS_SCHEMA_VERSION),
    theme: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .refine((value) => value !== 'liquid-glass', 'Liquid Glass is no longer supported'),
    visualStyle: VisualStyleSchema,
    timeFormat: TimeFormatSchema,
    showSeconds: z.boolean(),
    reducedMotion: z.boolean(),
    defaultTab: DefaultTabSchema,
    widgetLayout: WidgetLayoutSettingsSchema,
    focusMode: z.boolean(),
    fullscreenMode: z.boolean(),
    autoRefresh: z.boolean(),
    accentColor: HexColorSchema.nullable(),
    backgroundColor: HexColorSchema.nullable(),
    backgroundImageEnabled: z.boolean(),
    dyslexicFont: z.boolean().default(false),
    division: z.enum(['us', 'ms']).default('us'),
    notifications: NotificationSettingsSchema,
    personalPeriodNames: PersonalPeriodNamesSchema,
  })
  .strict();
export type UserSettings = z.infer<typeof UserSettingsSchema>;

export const ApiErrorSchema = z
  .object({
    code: z.string().trim().min(1).max(100),
    message: z.string().trim().min(1).max(500),
    status: z.number().int().min(400).max(599),
    retryable: z.boolean(),
  })
  .strict();
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const ExtensionScheduleResponseSchema = PublishedWeekSchema;
export type ExtensionScheduleResponse = PublishedWeek;

export const PublishRequestSchema = z
  .object({
    idempotencyKey: z.string().uuid(),
    changeSummary: z.string().trim().min(1).max(500),
  })
  .strict();
export type PublishRequest = z.infer<typeof PublishRequestSchema>;

export const PublishResultSchema = z
  .object({
    version: z.string().trim().min(1),
    publishedAt: IsoDateTimeSchema,
    publishedBy: EntityIdSchema,
  })
  .strict();
export type PublishResult = z.infer<typeof PublishResultSchema>;
