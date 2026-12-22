import { resolvePersonalPeriodName, type ScheduleBlock, type UserSettings } from '@bellframe/core';

const WEEKDAY_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  weekday: 'short',
});

const LONG_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});

function fromCalendarDate(calendarDate: string): Date | null {
  const date = new Date(`${calendarDate}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatWeekday(calendarDate: string): string {
  const date = fromCalendarDate(calendarDate);
  return date ? WEEKDAY_FORMATTER.format(date).toUpperCase() : '';
}

export function formatLongDate(calendarDate: string): string {
  const date = fromCalendarDate(calendarDate);
  return date ? LONG_DATE_FORMATTER.format(date) : calendarDate;
}

export function formatCountdown(
  secondsRemaining: number | null,
  showSeconds: boolean,
): string | null {
  if (secondsRemaining === null) return null;

  const totalSeconds = Math.max(0, Math.floor(secondsRemaining));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (!showSeconds) {
    const roundedMinutes = Math.max(0, Math.ceil(totalSeconds / 60));
    if (roundedMinutes >= 60) {
      const displayHours = Math.floor(roundedMinutes / 60);
      const displayMinutes = roundedMinutes % 60;
      return `${displayHours}:${String(displayMinutes).padStart(2, '0')}`;
    }
    return `${roundedMinutes} min`;
  }

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function parseTime(time: string): { hours: number; minutes: number } | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

export function formatClockTime(time: string, timeFormat: UserSettings['timeFormat']): string {
  const parsed = parseTime(time);
  if (!parsed) return time;

  if (timeFormat === '24h') {
    return `${String(parsed.hours).padStart(2, '0')}:${String(parsed.minutes).padStart(2, '0')}`;
  }

  const suffix = parsed.hours >= 12 ? 'PM' : 'AM';
  const hours = parsed.hours % 12 || 12;
  return `${hours}:${String(parsed.minutes).padStart(2, '0')} ${suffix}`;
}

export function formatBlockRange(
  block: ScheduleBlock,
  timeFormat: UserSettings['timeFormat'],
): string {
  return `${formatClockTime(block.startTime, timeFormat)} – ${formatClockTime(block.endTime, timeFormat)}`;
}

export function formatDuration(block: ScheduleBlock): string {
  const start = parseTime(block.startTime);
  const end = parseTime(block.endTime);
  if (!start || !end) return '';

  const startMinutes = start.hours * 60 + start.minutes;
  const endMinutes = end.hours * 60 + end.minutes;
  const duration = Math.max(0, endMinutes - startMinutes);
  return `${duration} min`;
}

function normalizeLabel(label: string): string {
  return label.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function blockSecondaryLabel(block: ScheduleBlock): string | null {
  if (block.courseLabel && normalizeLabel(block.courseLabel) !== normalizeLabel(block.name)) {
    return block.courseLabel;
  }
  if (block.period) {
    const periodLabel = `Period ${block.period}`;
    if (normalizeLabel(periodLabel) !== normalizeLabel(block.name)) return periodLabel;
  }
  return null;
}

export type BlockDisplayLabels = {
  primary: string;
  secondary: string | null;
};

/** Applies local personalization while retaining canonical schedule metadata. */
export function blockDisplayLabels(
  block: ScheduleBlock,
  settings: UserSettings,
): BlockDisplayLabels {
  const personalName = resolvePersonalPeriodName(block, settings);
  if (!personalName) {
    return { primary: block.name, secondary: blockSecondaryLabel(block) };
  }

  const primaryKey = personalName.toLocaleLowerCase();
  const metadata: string[] = [];
  const addMetadata = (label: string) => {
    const key = label.toLocaleLowerCase();
    if (key === primaryKey) return;
    if (metadata.some((item) => item.toLocaleLowerCase() === key)) return;
    metadata.push(label);
  };

  addMetadata(block.name);
  if (block.period) addMetadata(`Period ${block.period}`);

  return {
    primary: personalName,
    secondary: metadata.length > 0 ? metadata.join(' · ') : null,
  };
}

const DAY_LETTER_COLORS: Record<string, string> = {
  A: '#1976D2',
  B: '#002C5C',
  C: '#0D3F7A',
};

/** A/B/C day markers use the brand blues regardless of the published marker color. */
export function markerColor(marker: { code: string; color: string }): string {
  return DAY_LETTER_COLORS[marker.code.trim().toUpperCase()] ?? marker.color;
}

export function readableTextColor(background: string): '#071a39' | '#ffffff' {
  const match = /^#([0-9a-f]{6})$/i.exec(background);
  if (!match?.[1]) return '#ffffff';

  const hex = match[1];
  const red = Number.parseInt(hex.slice(0, 2), 16);
  const green = Number.parseInt(hex.slice(2, 4), 16);
  const blue = Number.parseInt(hex.slice(4, 6), 16);
  const luminance = (red * 299 + green * 587 + blue * 114) / 1000;
  return luminance > 154 ? '#071a39' : '#ffffff';
}
