import type { ScheduleBlock } from './contracts';
import { SCHOOL_BELL_DELAY_MS } from './constants';
import { getDateInTimeZone, isWeekendDate, zonedDateTimeToEpochMs } from './date-time';
import { validateScheduleBlocks, type ScheduleValidationIssue } from './validation';

export type ScheduleState =
  | 'before-school'
  | 'active-block'
  | 'passing'
  | 'between-blocks'
  | 'after-school'
  | 'no-school'
  | 'weekend'
  | 'unavailable';

export type ScheduleEngineInput = {
  now: Date;
  timezone: string;
  calendarDate: string;
  isSchoolDay: boolean;
  blocks: readonly ScheduleBlock[];
};

export type ScheduleEngineResult = {
  state: ScheduleState;
  currentBlock: ScheduleBlock | null;
  previousBlock: ScheduleBlock | null;
  nextBlock: ScheduleBlock | null;
  secondsRemaining: number | null;
  progress: number;
  statusText: string;
  warnings: readonly ScheduleValidationIssue[];
};

export type ScheduleBlockStatus = 'completed' | 'active' | 'upcoming';

type TimedBlock = {
  block: ScheduleBlock;
  startMs: number;
  endMs: number;
};

const findNextDisplayBlock = (
  timed: readonly TimedBlock[],
  startIndex: number,
): TimedBlock | null =>
  timed.slice(startIndex).find(({ block }) => block.type !== 'passing') ?? null;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const remainingSeconds = (untilMs: number, nowMs: number): number =>
  Math.max(0, Math.ceil((untilMs - nowMs) / 1000));

const baseResult = (
  state: ScheduleState,
  statusText: string,
  warnings: readonly ScheduleValidationIssue[],
  progress: number,
): ScheduleEngineResult => ({
  state,
  currentBlock: null,
  previousBlock: null,
  nextBlock: null,
  secondsRemaining: null,
  progress: clamp01(progress),
  statusText,
  warnings,
});

const activeStatusText = (block: ScheduleBlock): string => {
  switch (block.type) {
    case 'passing':
      return 'Passing time';
    case 'lunch':
      return 'Lunch is in progress';
    case 'advisory':
      return 'Advisory is in progress';
    case 'assembly':
      return 'Assembly is in progress';
    case 'exam':
      return 'Exam is in progress';
    case 'break':
      return 'Break is in progress';
    case 'class':
    case 'special':
      return `${block.name} is in progress`;
  }
};

export function evaluateSchedule(input: ScheduleEngineInput): ScheduleEngineResult {
  if (!Number.isFinite(input.now.getTime())) {
    return baseResult('unavailable', 'Schedule time is unavailable', [], 0);
  }

  const validation = validateScheduleBlocks(input.blocks);
  const warnings = validation.issues;

  if (!input.isSchoolDay) {
    return baseResult(
      isWeekendDate(input.calendarDate) ? 'weekend' : 'no-school',
      isWeekendDate(input.calendarDate) ? 'No school this weekend' : 'No school today',
      warnings,
      0,
    );
  }

  if (validation.sortedBlocks.length === 0) {
    return baseResult('unavailable', 'No schedule is available', warnings, 0);
  }

  let timed: TimedBlock[];
  try {
    timed = validation.sortedBlocks.map((block) => ({
      block,
      startMs:
        zonedDateTimeToEpochMs(input.calendarDate, block.startTime, input.timezone) +
        SCHOOL_BELL_DELAY_MS,
      endMs:
        zonedDateTimeToEpochMs(input.calendarDate, block.endTime, input.timezone) +
        SCHOOL_BELL_DELAY_MS,
    }));
  } catch {
    return baseResult('unavailable', 'Schedule timezone is unavailable', warnings, 0);
  }

  const nowMs = input.now.getTime();
  const first = timed[0];
  const last = timed[timed.length - 1];
  if (!first || !last) return baseResult('unavailable', 'No schedule is available', warnings, 0);

  if (nowMs < first.startMs) {
    const next = findNextDisplayBlock(timed, 0) ?? first;
    return {
      ...baseResult('before-school', 'School has not started yet', warnings, 0),
      nextBlock: next.block,
      secondsRemaining: remainingSeconds(next.startMs, nowMs),
    };
  }

  const activeIndex = timed.findIndex(({ startMs, endMs }) => nowMs >= startMs && nowMs < endMs);
  if (activeIndex >= 0) {
    const active = timed[activeIndex];
    if (!active) return baseResult('unavailable', 'No schedule is available', warnings, 0);
    const previous = timed[activeIndex - 1]?.block ?? null;
    const next = findNextDisplayBlock(timed, activeIndex + 1);
    const countdownEnd = active.block.type === 'passing' && next ? next.startMs : active.endMs;
    const duration = countdownEnd - active.startMs;
    return {
      state: active.block.type === 'passing' ? 'passing' : 'active-block',
      currentBlock: active.block,
      previousBlock: previous,
      nextBlock: next?.block ?? null,
      secondsRemaining: remainingSeconds(countdownEnd, nowMs),
      progress: clamp01(duration > 0 ? (nowMs - active.startMs) / duration : 1),
      statusText: activeStatusText(active.block),
      warnings,
    };
  }

  if (nowMs >= last.endMs) {
    return {
      ...baseResult('after-school', 'School is finished for today', warnings, 1),
      previousBlock: last.block,
    };
  }

  const nextIndex = timed.findIndex(({ startMs }) => startMs > nowMs);
  const next = nextIndex < 0 ? null : findNextDisplayBlock(timed, nextIndex);
  const previous = nextIndex <= 0 ? undefined : timed[nextIndex - 1];
  if (!next) {
    return {
      ...baseResult('after-school', 'School is finished for today', warnings, 1),
      previousBlock: last.block,
    };
  }

  const gapStart = previous?.endMs ?? first.startMs;
  const gapDuration = next.startMs - gapStart;
  return {
    state: 'between-blocks',
    currentBlock: null,
    previousBlock: previous?.block ?? null,
    nextBlock: next.block,
    secondsRemaining: remainingSeconds(next.startMs, nowMs),
    progress: clamp01(gapDuration > 0 ? (nowMs - gapStart) / gapDuration : 1),
    statusText: `Passing time until ${next.block.name}`,
    warnings,
  };
}

export const getScheduleState = evaluateSchedule;

export function getScheduleBlockStatus(
  block: ScheduleBlock,
  calendarDate: string,
  now: Date,
  timezone: string,
): ScheduleBlockStatus {
  const startMs =
    zonedDateTimeToEpochMs(calendarDate, block.startTime, timezone) + SCHOOL_BELL_DELAY_MS;
  const endMs =
    zonedDateTimeToEpochMs(calendarDate, block.endTime, timezone) + SCHOOL_BELL_DELAY_MS;
  const nowMs = now.getTime();
  if (nowMs < startMs) return 'upcoming';
  if (nowMs >= endMs) return 'completed';
  return 'active';
}

export function isScheduleForCurrentDate(
  calendarDate: string,
  now: Date,
  timezone: string,
): boolean {
  return getDateInTimeZone(now, timezone) === calendarDate;
}
