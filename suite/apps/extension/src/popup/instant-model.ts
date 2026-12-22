import { SCHOOL_BELL_DELAY_MS } from '@bellframe/core/constants';

export const POPUP_STARTUP_VERSION = 7;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLOCK_TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const PERSONAL_PERIOD = /^([1-7])P?$/i;
const BLOCK_TYPES = new Set([
  'class',
  'passing',
  'lunch',
  'advisory',
  'assembly',
  'exam',
  'break',
  'special',
]);
const PERSONAL_PERIODS = ['1', '2', '3', '4', '5', '6', '7'] as const;

export type PopupStartupSettings = {
  theme: string;
  visualStyle: 'neo' | 'basic';
  timeFormat: '12h' | '24h';
  showSeconds: boolean;
  reducedMotion: boolean;
  defaultTab: 'time' | 'schedule' | 'widgets' | 'personalization';
  focusMode: boolean;
  accentColor: string | null;
  backgroundColor: string | null;
  backgroundImageEnabled: boolean;
  personalPeriodNames: Record<(typeof PERSONAL_PERIODS)[number], string>;
  division?: 'us' | 'ms';
};

export type PopupStartupTheme = {
  background: string;
  surface: string;
  surfaceStrong: string;
  primaryText: string;
  secondaryText: string;
  border: string;
  accent: string;
  accentStrong: string;
  backdrop: string;
  success: string;
  warning: string;
  error: string;
};

export type PopupStartupAppearance = {
  backgroundImagePreview?: string;
  backgroundImageColor?: string;
};

export type PopupStartupBlock = {
  name: string;
  type: string;
  startTime: string;
  endTime: string;
  startMs: number;
  endMs: number;
  period?: string;
  courseLabel?: string;
};

export type PopupStartupDay = {
  date: string;
  isSchoolDay: boolean;
  blocks: PopupStartupBlock[];
};

export type PopupStartupRecord = {
  version: typeof POPUP_STARTUP_VERSION;
  scope: 'public';
  weekStart: string;
  validatedAtMs: number;
  settings: PopupStartupSettings;
  themeTokens?: PopupStartupTheme;
  appearance?: PopupStartupAppearance;
  days: PopupStartupDay[];
};

export type PopupStartupResult = {
  state:
    | 'before-school'
    | 'active-block'
    | 'passing'
    | 'between-blocks'
    | 'after-school'
    | 'no-school'
    | 'unavailable';
  currentBlock: PopupStartupBlock | null;
  nextBlock: PopupStartupBlock | null;
  secondsRemaining: number | null;
  progress: number;
  statusText: string;
};

export type PopupStartupStorageReader = {
  get(keys: readonly string[]): Promise<Record<string, unknown>>;
};

export function resolvePopupStartupTheme(
  settings: Pick<PopupStartupSettings, 'theme' | 'visualStyle'>,
): string {
  return settings.theme;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isRealIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return (
    date.getUTCFullYear() === Number(match[1]) &&
    date.getUTCMonth() + 1 === Number(match[2]) &&
    date.getUTCDate() === Number(match[3])
  );
}

function weekStartForDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1));
  const isoDay = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 1 - isoDay);
  return `${date.getUTCFullYear().toString().padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function dateInTimeZone(now: Date, timezone: string): string | null {
  try {
    const values: Record<string, string> = {};
    const formatter = new Intl.DateTimeFormat('en-CA-u-ca-iso8601', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    for (const part of formatter.formatToParts(now)) {
      if (part.type !== 'literal') values[part.type] = part.value;
    }
    return values.year && values.month && values.day
      ? `${values.year}-${values.month}-${values.day}`
      : null;
  } catch {
    return null;
  }
}

function parseSettings(value: unknown): PopupStartupSettings | null {
  if (!isRecord(value)) return null;
  const names = value.personalPeriodNames;
  if (!isRecord(names)) return null;
  for (const period of PERSONAL_PERIODS) {
    if (typeof names[period] !== 'string' || names[period].length > 80) return null;
  }
  if (
    typeof value.theme !== 'string' ||
    value.theme.length < 1 ||
    value.theme.length > 100 ||
    (value.visualStyle !== 'neo' && value.visualStyle !== 'basic') ||
    (value.timeFormat !== '12h' && value.timeFormat !== '24h') ||
    typeof value.showSeconds !== 'boolean' ||
    typeof value.reducedMotion !== 'boolean' ||
    (value.defaultTab !== 'time' &&
      value.defaultTab !== 'schedule' &&
      value.defaultTab !== 'widgets' &&
      value.defaultTab !== 'personalization') ||
    typeof value.focusMode !== 'boolean' ||
    (value.accentColor !== null &&
      (typeof value.accentColor !== 'string' || !HEX_COLOR.test(value.accentColor))) ||
    (value.backgroundColor !== null &&
      (typeof value.backgroundColor !== 'string' || !HEX_COLOR.test(value.backgroundColor))) ||
    typeof value.backgroundImageEnabled !== 'boolean' ||
    (value.division !== undefined && value.division !== 'us' && value.division !== 'ms')
  ) {
    return null;
  }
  return value as PopupStartupSettings;
}

function parseTheme(value: unknown): PopupStartupTheme | null | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) return null;
  const keys: Array<keyof PopupStartupTheme> = [
    'background',
    'surface',
    'surfaceStrong',
    'primaryText',
    'secondaryText',
    'border',
    'accent',
    'accentStrong',
    'backdrop',
    'success',
    'warning',
    'error',
  ];
  if (keys.some((key) => typeof value[key] !== 'string' || !HEX_COLOR.test(value[key]))) {
    return null;
  }
  return value as PopupStartupTheme;
}

function parseAppearance(value: unknown): PopupStartupAppearance | null | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) return null;
  if (
    value.backgroundImageColor !== undefined &&
    (typeof value.backgroundImageColor !== 'string' || !HEX_COLOR.test(value.backgroundImageColor))
  )
    return null;
  if (value.backgroundImagePreview !== undefined) {
    if (
      typeof value.backgroundImagePreview !== 'string' ||
      value.backgroundImagePreview.length > 36_000 ||
      !/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(value.backgroundImagePreview)
    )
      return null;
  }
  return value;
}

function parseBlock(value: unknown, date: string): PopupStartupBlock | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.name !== 'string' ||
    value.name.trim().length < 1 ||
    value.name.length > 240 ||
    typeof value.type !== 'string' ||
    !BLOCK_TYPES.has(value.type) ||
    typeof value.startTime !== 'string' ||
    !CLOCK_TIME.test(value.startTime) ||
    typeof value.endTime !== 'string' ||
    !CLOCK_TIME.test(value.endTime) ||
    typeof value.startMs !== 'number' ||
    !Number.isFinite(value.startMs) ||
    typeof value.endMs !== 'number' ||
    !Number.isFinite(value.endMs) ||
    value.endMs <= value.startMs ||
    (value.period !== undefined &&
      (typeof value.period !== 'string' || value.period.length > 40)) ||
    (value.courseLabel !== undefined &&
      (typeof value.courseLabel !== 'string' || value.courseLabel.length > 240))
  ) {
    return null;
  }
  const noonUtc = Date.parse(`${date}T12:00:00.000Z`);
  if (Math.abs(value.startMs - noonUtc) > 36 * 60 * 60 * 1000) return null;
  return value as PopupStartupBlock;
}

export function parsePopupStartupRecord(value: unknown): PopupStartupRecord | null {
  if (!isRecord(value) || value.version !== POPUP_STARTUP_VERSION) return null;
  if (
    value.scope !== 'public' ||
    !isRealIsoDate(value.weekStart) ||
    typeof value.validatedAtMs !== 'number' ||
    !Number.isFinite(value.validatedAtMs) ||
    value.validatedAtMs < 0 ||
    !Array.isArray(value.days) ||
    value.days.length < 1 ||
    value.days.length > 7
  ) {
    return null;
  }
  const settings = parseSettings(value.settings);
  const themeTokens = parseTheme(value.themeTokens);
  const appearance = parseAppearance(value.appearance);
  if (!settings || themeTokens === null || appearance === null) return null;
  const dates = new Set<string>();
  const days: PopupStartupDay[] = [];
  for (const item of value.days) {
    if (!isRecord(item) || !isRealIsoDate(item.date) || typeof item.isSchoolDay !== 'boolean') {
      return null;
    }
    if (dates.has(item.date) || weekStartForDate(item.date) !== value.weekStart) return null;
    dates.add(item.date);
    if (!Array.isArray(item.blocks) || item.blocks.length > 200) return null;
    const blocks: PopupStartupBlock[] = [];
    let previousEnd = -Infinity;
    for (const rawBlock of item.blocks) {
      const block = parseBlock(rawBlock, item.date);
      if (!block || block.startMs < previousEnd) return null;
      blocks.push(block);
      previousEnd = block.endMs;
    }
    days.push({ date: item.date, isSchoolDay: item.isSchoolDay, blocks });
  }
  return {
    version: POPUP_STARTUP_VERSION,
    scope: 'public',
    weekStart: value.weekStart,
    validatedAtMs: value.validatedAtMs,
    settings,
    ...(themeTokens ? { themeTokens } : {}),
    ...(appearance ? { appearance } : {}),
    days,
  };
}

export function parseTrustedPopupStartup(
  recordValue: unknown,
  options: {
    timezone: string;
    now?: Date;
  },
): PopupStartupRecord | null {
  const record = parsePopupStartupRecord(recordValue);
  const now = options.now ?? new Date();
  const today = dateInTimeZone(now, options.timezone);
  if (!record || !today) return null;
  if (record.weekStart !== weekStartForDate(today)) return null;
  if (!record.days.some((day) => day.date === today)) return null;
  return record;
}

export async function readTrustedPopupStartup(
  storage: PopupStartupStorageReader,
  startupKey: string,
  options: {
    timezone: string;
    now?: Date;
  },
): Promise<PopupStartupRecord | null> {
  const values = await storage.get([startupKey]);
  return parseTrustedPopupStartup(values[startupKey], options);
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const remainingSeconds = (untilMs: number, nowMs: number) =>
  Math.max(0, Math.ceil((untilMs - nowMs) / 1000));
const nextDisplayBlock = (blocks: readonly PopupStartupBlock[], start: number) =>
  blocks.slice(start).find((block) => block.type !== 'passing') ?? null;

export function evaluatePopupStartup(
  record: PopupStartupRecord,
  now = new Date(),
  timezone = 'America/New_York',
): PopupStartupResult {
  const today = dateInTimeZone(now, timezone);
  const day = today ? record.days.find((candidate) => candidate.date === today) : undefined;
  const base = (state: PopupStartupResult['state'], statusText: string, progress: number) => ({
    state,
    currentBlock: null,
    nextBlock: null,
    secondsRemaining: null,
    progress: clamp01(progress),
    statusText,
  });
  if (!day) return base('unavailable', 'Schedule is unavailable', 0);
  if (!day.isSchoolDay) return base('no-school', 'No school today', 0);
  const blocks = day.blocks;
  if (blocks.length === 0) return base('unavailable', 'No schedule is available', 0);
  const nowMs = now.getTime();
  const delayedBlocks = blocks.map((block) => ({
    ...block,
    startMs: block.startMs + SCHOOL_BELL_DELAY_MS,
    endMs: block.endMs + SCHOOL_BELL_DELAY_MS,
  }));
  const firstDelayed = delayedBlocks[0];
  const lastDelayed = delayedBlocks[delayedBlocks.length - 1];
  if (!firstDelayed || !lastDelayed) return base('unavailable', 'No schedule is available', 0);
  if (nowMs < firstDelayed.startMs) {
    const next = nextDisplayBlock(delayedBlocks, 0) ?? firstDelayed;
    return {
      ...base('before-school', 'School has not started yet', 0),
      nextBlock: next,
      secondsRemaining: remainingSeconds(next.startMs, nowMs),
    };
  }
  const activeIndex = delayedBlocks.findIndex(
    (block) => nowMs >= block.startMs && nowMs < block.endMs,
  );
  if (activeIndex >= 0) {
    const active = delayedBlocks[activeIndex]!;
    const next = nextDisplayBlock(delayedBlocks, activeIndex + 1);
    const countdownEnd = active.type === 'passing' && next ? next.startMs : active.endMs;
    const duration = countdownEnd - active.startMs;
    return {
      state: active.type === 'passing' ? 'passing' : 'active-block',
      currentBlock: active,
      nextBlock: next,
      secondsRemaining: remainingSeconds(countdownEnd, nowMs),
      progress: clamp01(duration > 0 ? (nowMs - active.startMs) / duration : 1),
      statusText: active.type === 'passing' ? 'Passing time' : `${active.name} is in progress`,
    };
  }
  if (nowMs >= lastDelayed.endMs) return base('after-school', 'School is finished for today', 1);
  const nextIndex = delayedBlocks.findIndex((block) => block.startMs > nowMs);
  const next = nextIndex < 0 ? null : nextDisplayBlock(delayedBlocks, nextIndex);
  if (!next) return base('after-school', 'School is finished for today', 1);
  const previous = nextIndex > 0 ? delayedBlocks[nextIndex - 1] : undefined;
  const gapStart = previous?.endMs ?? firstDelayed.startMs;
  const duration = next.startMs - gapStart;
  return {
    state: 'between-blocks',
    currentBlock: null,
    nextBlock: next,
    secondsRemaining: remainingSeconds(next.startMs, nowMs),
    progress: clamp01(duration > 0 ? (nowMs - gapStart) / duration : 1),
    statusText: `Passing time until ${next.name}`,
  };
}

export function displayLabels(block: PopupStartupBlock, settings: PopupStartupSettings) {
  const matched =
    block.type === 'class' && block.period ? PERSONAL_PERIOD.exec(block.period.trim()) : null;
  const personalName = matched?.[1]
    ? settings.personalPeriodNames[matched[1] as keyof typeof settings.personalPeriodNames].trim()
    : '';
  if (!personalName) {
    return {
      primary: block.name,
      secondary:
        block.courseLabel && block.courseLabel !== block.name
          ? block.courseLabel
          : block.period
            ? `Period ${block.period}`
            : null,
    };
  }
  const metadata = [block.name, block.period ? `Period ${block.period}` : null]
    .filter((label): label is string => Boolean(label))
    .filter(
      (label, index, labels) =>
        label.toLowerCase() !== personalName.toLowerCase() &&
        labels.findIndex((candidate) => candidate.toLowerCase() === label.toLowerCase()) === index,
    );
  return { primary: personalName, secondary: metadata.join(' - ') || null };
}

export function formatPopupCountdown(secondsRemaining: number | null, showSeconds: boolean) {
  if (secondsRemaining === null) return null;
  const total = Math.max(0, Math.floor(secondsRemaining));
  if (!showSeconds) {
    const roundedMinutes = Math.ceil(total / 60);
    return roundedMinutes >= 60
      ? `${Math.floor(roundedMinutes / 60)}:${String(roundedMinutes % 60).padStart(2, '0')}`
      : `${roundedMinutes} min`;
  }
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatPopupClock(time: string, format: '12h' | '24h') {
  if (format === '24h') return time;
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`;
}

export function formatPopupDate(date: string) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${date}T12:00:00.000Z`));
}
