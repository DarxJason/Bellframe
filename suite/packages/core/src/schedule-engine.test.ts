import { describe, expect, it } from 'vitest';

import type { ScheduleBlock } from './contracts';
import { SCHOOL_BELL_DELAY_MS } from './constants';
import { findScheduleDayByDate, zonedDateTimeToEpochMs } from './date-time';
import { DEMO_SPECIAL_STATE_DAYS } from './demo';
import { evaluateSchedule, getScheduleBlockStatus } from './schedule-engine';

const timezone = 'America/New_York';
const date = '2026-08-17';
const at = (time: string, offsetMs = 0): Date =>
  new Date(zonedDateTimeToEpochMs(date, time, timezone) + offsetMs);

const block = (
  id: string,
  name: string,
  type: ScheduleBlock['type'],
  startTime: string,
  endTime: string,
  sortOrder: number,
): ScheduleBlock => ({ id, name, type, startTime, endTime, sortOrder });

const blocks: ScheduleBlock[] = [
  block('class-1', 'English 10', 'class', '08:00', '08:48', 10),
  block('passing-1', 'Passing Period', 'passing', '08:48', '08:54', 20),
  block('class-2', 'Chemistry', 'class', '08:54', '09:42', 30),
  block('lunch', 'Lunch', 'lunch', '09:50', '10:20', 40),
];

const run = (now: Date, inputBlocks = blocks, isSchoolDay = true) =>
  evaluateSchedule({ now, timezone, calendarDate: date, isSchoolDay, blocks: inputBlocks });

describe('evaluateSchedule', () => {
  it('reports before school and counts down to the first block', () => {
    const result = run(at('07:59'));
    expect(result.state).toBe('before-school');
    expect(result.nextBlock?.id).toBe('class-1');
    expect(result.secondsRemaining).toBe(60);
    expect(result.progress).toBe(0);
  });

  it('switches exactly at each boundary', () => {
    expect(run(at('08:00', -1)).state).toBe('before-school');
    expect(run(at('08:00', SCHOOL_BELL_DELAY_MS)).currentBlock?.id).toBe('class-1');
    expect(run(at('08:48', -1)).currentBlock?.id).toBe('class-1');
    expect(run(at('08:48', SCHOOL_BELL_DELAY_MS)).currentBlock?.id).toBe('passing-1');
    expect(run(at('08:54', SCHOOL_BELL_DELAY_MS)).currentBlock?.id).toBe('class-2');
    expect(run(at('09:42', -1)).currentBlock?.id).toBe('class-2');
    expect(run(at('09:42', SCHOOL_BELL_DELAY_MS)).state).toBe('between-blocks');
  });

  it('calculates active countdown and clamped progress', () => {
    const result = run(at('08:24', SCHOOL_BELL_DELAY_MS));
    expect(result.state).toBe('active-block');
    expect(result.secondsRemaining).toBe(24 * 60);
    expect(result.progress).toBeCloseTo(0.5);
    expect(result.previousBlock).toBeNull();
    expect(result.nextBlock?.id).toBe('class-2');
    expect(result.progress).toBeGreaterThanOrEqual(0);
    expect(result.progress).toBeLessThanOrEqual(1);
  });

  it('prefers an explicit passing block over an inferred gap', () => {
    const explicit = run(at('08:50', SCHOOL_BELL_DELAY_MS));
    expect(explicit.state).toBe('passing');
    expect(explicit.nextBlock?.id).toBe('class-2');
    const inferred = run(at('09:45', SCHOOL_BELL_DELAY_MS));
    expect(inferred.state).toBe('between-blocks');
    expect(inferred.currentBlock).toBeNull();
    expect(inferred.previousBlock?.id).toBe('class-2');
    expect(inferred.nextBlock?.id).toBe('lunch');
    expect(inferred.secondsRemaining).toBe(5 * 60);
  });

  it('treats an unlisted gap as passing time to the real next class', () => {
    const withoutPassingBlock = [blocks[0]!, blocks[2]!];
    const result = run(at('08:50', SCHOOL_BELL_DELAY_MS), withoutPassingBlock);

    expect(result.state).toBe('between-blocks');
    expect(result.currentBlock).toBeNull();
    expect(result.nextBlock?.id).toBe('class-2');
    expect(result.secondsRemaining).toBe(4 * 60);
    expect(result.statusText).toBe('Passing time until Chemistry');
  });

  it('handles blocks that touch without manufacturing a gap', () => {
    const touching = [
      block('one', 'One', 'class', '08:00', '09:00', 10),
      block('two', 'Two', 'class', '09:00', '10:00', 20),
    ];
    const result = run(at('09:00', SCHOOL_BELL_DELAY_MS), touching);
    expect(result.state).toBe('active-block');
    expect(result.currentBlock?.id).toBe('two');
  });

  it.each([
    ['lunch', 'lunch'],
    ['advisory', 'advisory'],
    ['assembly', 'assembly'],
    ['exam', 'exam'],
    ['break', 'break'],
    ['special', 'special'],
  ] as const)('supports an active %s block', (_label, type) => {
    const result = run(at('08:30'), [block(type, type, type, '08:00', '09:00', 10)]);
    expect(result.state).toBe('active-block');
    expect(result.currentBlock?.type).toBe(type);
  });

  it('reports after school at the exact final boundary without a negative countdown', () => {
    const result = run(at('10:20', SCHOOL_BELL_DELAY_MS));
    expect(result.state).toBe('after-school');
    expect(result.secondsRemaining).toBeNull();
    expect(result.progress).toBe(1);
  });

  it('distinguishes weekend and weekday no-school dates', () => {
    const saturday = evaluateSchedule({
      now: new Date(zonedDateTimeToEpochMs('2026-08-22', '09:00', timezone)),
      timezone,
      calendarDate: '2026-08-22',
      isSchoolDay: false,
      blocks: [],
    });
    expect(saturday.state).toBe('weekend');
    expect(run(at('09:00'), [], false).state).toBe('no-school');
  });

  it('does not assume all weekends are no-school days', () => {
    const saturdayDate = '2026-08-22';
    const result = evaluateSchedule({
      now: new Date(zonedDateTimeToEpochMs(saturdayDate, '08:30', timezone)),
      timezone,
      calendarDate: saturdayDate,
      isSchoolDay: true,
      blocks: [block('event', 'Testing', 'special', '08:00', '09:00', 10)],
    });
    expect(result.state).toBe('active-block');
  });

  it('returns unavailable for a school day with no valid blocks', () => {
    expect(run(at('09:00'), []).state).toBe('unavailable');
  });

  it('supports a single block', () => {
    const one = [block('one', 'One', 'class', '08:00', '09:00', 10)];
    expect(run(at('07:30'), one).state).toBe('before-school');
    expect(run(at('08:30'), one).state).toBe('active-block');
    expect(run(at('09:00', SCHOOL_BELL_DELAY_MS), one).state).toBe('after-school');
  });

  it('sorts unsorted data safely and emits a warning', () => {
    const result = run(at('08:30'), [blocks[2]!, blocks[0]!, blocks[1]!]);
    expect(result.currentBlock?.id).toBe('class-1');
    expect(result.warnings.some((warning) => warning.code === 'unsorted')).toBe(true);
  });

  it('warns about overlaps and duplicate blocks without crashing', () => {
    const invalid = [
      block('one', 'One', 'class', '08:00', '09:00', 10),
      block('two', 'Two', 'class', '08:30', '09:30', 20),
      block('two-copy', 'Two', 'class', '08:30', '09:30', 30),
    ];
    const result = run(at('08:45'), invalid);
    expect(result.currentBlock?.id).toBe('one');
    expect(result.warnings.some((warning) => warning.code === 'overlap')).toBe(true);
    expect(result.warnings.some((warning) => warning.code === 'duplicate-block')).toBe(true);
  });

  it('never returns negative remaining seconds around a transition', () => {
    for (const offset of [-1, 0, 1]) {
      const result = run(at('08:48', offset));
      if (result.secondsRemaining !== null)
        expect(result.secondsRemaining).toBeGreaterThanOrEqual(0);
    }
  });

  it('uses America/New_York rather than the browser timezone', () => {
    const absoluteInstant = new Date('2026-08-17T12:24:00.000Z');
    expect(run(absoluteInstant).currentBlock?.id).toBe('class-1');
  });

  it('uses the correct DST offset on both sides of the spring transition', () => {
    expect(zonedDateTimeToEpochMs('2026-03-06', '08:00', timezone)).toBe(
      Date.parse('2026-03-06T13:00:00.000Z'),
    );
    expect(zonedDateTimeToEpochMs('2026-03-09', '08:00', timezone)).toBe(
      Date.parse('2026-03-09T12:00:00.000Z'),
    );
  });

  it('resolves exact-date special overrides rather than rotating by weekday', () => {
    const days = Object.values(DEMO_SPECIAL_STATE_DAYS);
    const selected = findScheduleDayByDate(days, DEMO_SPECIAL_STATE_DAYS.exam.date);
    expect(selected?.marker.code).toBe('Exam');
    expect(selected?.blocks[0]?.type).toBe('exam');
  });

  it('classifies rows as completed, active, or upcoming at exact boundaries', () => {
    expect(getScheduleBlockStatus(blocks[0]!, date, at('07:59'), timezone)).toBe('upcoming');
    expect(getScheduleBlockStatus(blocks[0]!, date, at('08:00', -1), timezone)).toBe('upcoming');
    expect(
      getScheduleBlockStatus(blocks[0]!, date, at('08:00', SCHOOL_BELL_DELAY_MS), timezone),
    ).toBe('active');
    expect(
      getScheduleBlockStatus(blocks[0]!, date, at('08:48', SCHOOL_BELL_DELAY_MS), timezone),
    ).toBe('completed');
  });
});
