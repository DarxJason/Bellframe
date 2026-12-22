import { describe, expect, it } from 'vitest';

import { SIDE_PANEL_TOUR, skipTarget, WIDGET_TOUR, type TourStep } from './tour-steps';

const ids = (steps: readonly TourStep[], filter: (step: TourStep) => boolean) =>
  steps.filter(filter).map((step) => step.id);

describe('tour steps', () => {
  it('skip jumps to the next required step or ends the tour', () => {
    const steps: TourStep[] = [
      { id: 'a', title: '', body: '' },
      { id: 'b', title: '', body: '' },
      { id: 'c', title: '', body: '', required: true },
      { id: 'd', title: '', body: '' },
    ];
    expect(skipTarget(steps, 0)).toBe(2);
    expect(skipTarget(steps, 1)).toBe(2);
    expect(skipTarget(steps, 3)).toBe(4);
  });

  it('requires the top menu, the bottom tabs, the schedule page, and themes', () => {
    expect(ids(SIDE_PANEL_TOUR, (step) => Boolean(step.required))).toEqual([
      'launch-surface',
      'focus-mode',
      'fullscreen',
      'settings',
      'tab-schedule',
      'schedule-view',
      'tab-widgets',
      'tab-personalize',
      'appearance',
    ]);
  });

  it('starts by asking for a name and keeps the widget tour skippable', () => {
    expect(SIDE_PANEL_TOUR[0]?.kind).toBe('name');
    expect(SIDE_PANEL_TOUR.at(-1)?.title).toContain('{name}');
    expect(WIDGET_TOUR.some((step) => step.required)).toBe(false);
  });
});
