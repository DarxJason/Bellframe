import { describe, expect, it } from 'vitest';
import day from '../../../../examples/day.json';
import { ScheduleBlockSchema } from './contracts';
import { evaluateSchedule } from './schedule-engine';

// Keep the app engine aligned with the executable public example at bell boundaries.
describe('public example', () => {
  const blocks = day.blocks.map((block) => ScheduleBlockSchema.parse(block));
  it.each([
    ['08:59', 'before-school', 60],
    ['09:30', 'active-block', 1800],
    ['10:00', 'between-blocks', 600],
    ['10:10', 'active-block', 3000],
    ['11:00', 'after-school', null],
  ])('evaluates %s UTC', (time, state, secondsRemaining) => {
    const now = new Date(day.calendarDate + 'T' + time + ':00Z');
    expect(evaluateSchedule({ ...day, blocks, now })).toMatchObject({
      state,
      secondsRemaining,
      warnings: [],
    });
  });
});
