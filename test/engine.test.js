import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateSchedule, validateScheduleBlocks, addDaysToIsoDate, zonedDateTimeToEpochMs } from '../dist/index.js';

const block = { id: 'a', name: 'Studio', type: 'class', startTime: '10:00', endTime: '11:00', sortOrder: 0 };
const lab = { ...block, id: 'b', name: 'Lab', startTime: '11:10', endTime: '12:00', sortOrder: 1 };
const at = (time, overrides = {}) => evaluateSchedule({
  now: new Date('2030-01-14T' + time + 'Z'), calendarDate: '2030-01-14',
  timezone: 'UTC', isSchoolDay: true, blocks: [block, lab], ...overrides,
});

test('uses half-open intervals and counts down to the next block', () => {
  assert.equal(at('09:59:59').secondsRemaining, 1);
  assert.equal(at('10:00').state, 'active-block');
  assert.equal(at('10:30').progress, 0.5);
  assert.equal(at('11:00').state, 'between-blocks');
  assert.equal(at('11:00').secondsRemaining, 600);
  assert.equal(at('11:10').currentBlock.id, 'b');
  assert.equal(at('12:00').state, 'after-school');
});

test('explicit passing time points to the next class', () => {
  const passing = { ...block, id: 'p', type: 'passing', startTime: '11:00', endTime: '11:10' };
  const result = at('11:03', { blocks: [block, passing, lab] });
  assert.equal(result.state, 'passing');
  assert.equal(result.nextBlock.id, 'b');
  assert.equal(result.secondsRemaining, 420);
});

test('distinguishes closures from missing schedules', () => {
  assert.equal(at('10:30', { isSchoolDay: false }).state, 'no-school');
  assert.equal(at('10:30', { blocks: [] }).state, 'unavailable');
  assert.equal(at('10:30', { timezone: 'Invalid/Zone' }).state, 'unavailable');
});

test('reports conflicts and sorts without mutating input', () => {
  const blocks = [lab, block];
  assert.equal(validateScheduleBlocks(blocks).sortedBlocks[0].id, 'a');
  assert.equal(blocks[0].id, 'b');
  assert.equal(validateScheduleBlocks([block, block]).valid, false);
  assert.equal(validateScheduleBlocks([block, { ...lab, startTime: '10:45' }]).valid, false);
});

test('local noon follows daylight saving across a calendar day', () => {
  const noon = date => zonedDateTimeToEpochMs(date, '12:00', 'Europe/Paris');
  const day = '2030-03-30';
  assert.equal(noon(addDaysToIsoDate(day, 1)) - noon(day), 23 * 3600000);
});

test('malformed entries produce issues and preserve usable blocks', () => {
  const result = validateScheduleBlocks([null, block, undefined]);
  assert.equal(result.valid, false);
  assert.deepEqual(result.issues.map(issue => issue.code), ['invalid-block', 'invalid-block']);
  assert.deepEqual(result.sortedBlocks, [block]);
});
