import { describe, expect, it } from 'vitest';
import { DEMO_SCHEDULE_TEMPLATES } from '@bellframe/core';
import { getTemplateDismissalTimes } from './dismissalTimes';

describe('template dismissal times', () => {
  it('uses the latest valid block end time and labels active schedule variants', () => {
    expect(
      getTemplateDismissalTimes([
        {
          id: 'a',
          name: 'A Schedule',
          isActive: true,
          blocks: [
            {
              id: 'a2',
              name: 'Last',
              type: 'class',
              startTime: '14:00',
              endTime: '15:00',
              sortOrder: 2,
            },
            {
              id: 'a1',
              name: 'First',
              type: 'class',
              startTime: '08:00',
              endTime: '16:00',
              sortOrder: 1,
            },
          ],
        },
        {
          id: 'a-early',
          name: 'A Schedule (Early dismissal)',
          isActive: true,
          blocks: [
            {
              id: 'ae1',
              name: 'Last',
              type: 'class',
              startTime: '14:00',
              endTime: '14:30',
              sortOrder: 1,
            },
          ],
        },
        {
          id: 'b',
          name: 'B Schedule',
          isActive: true,
          blocks: [
            {
              id: 'b1',
              name: 'Last',
              type: 'class',
              startTime: '14:00',
              endTime: '14:55',
              sortOrder: 1,
            },
          ],
        },
        {
          id: 'c',
          name: 'C Schedule',
          isActive: true,
          blocks: [
            {
              id: 'c1',
              name: 'Last',
              type: 'class',
              startTime: '14:00',
              endTime: '14:40',
              sortOrder: 1,
            },
          ],
        },
      ]),
    ).toEqual([
      { id: 'a', key: 'A', label: 'A Schedule', time: '4:00 PM' },
      { id: 'a-early', key: 'A', label: 'A Schedule (Early dismissal)', time: '2:30 PM' },
      { id: 'b', key: 'B', label: 'B Schedule', time: '2:55 PM' },
      { id: 'c', key: 'C', label: 'C Schedule', time: '2:40 PM' },
    ]);
  });

  it('omits missing or empty schedule templates', () => {
    expect(
      getTemplateDismissalTimes([
        {
          id: 'archived',
          name: 'A Archived',
          isActive: false,
          blocks: [
            {
              id: 'a',
              name: 'Block',
              type: 'class',
              startTime: '14:00',
              endTime: '15:00',
              sortOrder: 1,
            },
          ],
        },
        { id: 'empty', name: 'B Schedule', isActive: true, blocks: [] },
        { id: 'other', name: 'P Schedule', isActive: true, blocks: [] },
      ]),
    ).toEqual([]);
  });

  it('shows the configured A, B, and C dismissal times from the schedule definitions', () => {
    expect(getTemplateDismissalTimes(DEMO_SCHEDULE_TEMPLATES)).toEqual([
      { id: 'demo-template-a', key: 'A', label: 'A Schedule', time: '2:45 PM' },
      { id: 'demo-template-b', key: 'B', label: 'B Schedule', time: '1:50 PM' },
      { id: 'demo-template-c', key: 'C', label: 'C Schedule', time: '1:50 PM' },
    ]);
  });
});
