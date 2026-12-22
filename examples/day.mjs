import assert from 'node:assert/strict';
import { evaluateSchedule, validateScheduleBlocks } from '../dist/index.js';
import day from './day.json' with { type: 'json' };

const validation = validateScheduleBlocks(day.blocks);
assert.ok(validation.valid, JSON.stringify(validation.issues));

// The instants are UTC. The two blocks use the local clock in Paris.
for (const [time, state, current, next, seconds] of [
  ['08:59', 'before-school', null, 'Studio', 60],
  ['09:30', 'active-block', 'Studio', 'Robotics', 1800],
  ['10:00', 'between-blocks', null, 'Robotics', 600],
  ['10:10', 'active-block', 'Robotics', null, 3000],
  ['11:00', 'after-school', null, null, null],
]) {
  const now = new Date(day.calendarDate + 'T' + time + ':00Z');
  const result = evaluateSchedule({ ...day, now });
  assert.deepEqual(
    [result.state, result.currentBlock?.name ?? null, result.nextBlock?.name ?? null, result.secondsRemaining],
    [state, current, next, seconds],
  );
  console.log(time + ' UTC', result.statusText, seconds === null ? '' : seconds + 's remaining');
}
