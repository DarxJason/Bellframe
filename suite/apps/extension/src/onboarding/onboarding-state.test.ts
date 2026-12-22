import { describe, expect, it } from 'vitest';

import {
  claimVersionSplash,
  completeOnboarding,
  readOnboarding,
  saveTourProgress,
} from './onboarding-state';

describe('onboarding state', () => {
  it('keeps a tour completed when progress saves are still in flight', async () => {
    // The last steps save progress without being awaited; completion must still win.
    const saves = [10, 11, 12, 13].map((index) => saveTourProgress('sidePanelTour', index));
    const done = completeOnboarding('sidePanelTour');
    const late = saveTourProgress('sidePanelTour', 13);
    await Promise.all([...saves, done, late]);

    const state = await readOnboarding();
    expect(state.sidePanelTour).toBe(true);
    expect(state.progress.sidePanelTour).toBeUndefined();
  });

  it('does not record progress for a tour that is already complete', async () => {
    await completeOnboarding('widgetTour');
    await saveTourProgress('widgetTour', 1);
    const state = await readOnboarding();
    expect(state.widgetTour).toBe(true);
    expect(state.progress.widgetTour).toBeUndefined();
  });

  it('shows the version splash only once per device', async () => {
    expect(await claimVersionSplash()).toBe(true);
    expect(await claimVersionSplash()).toBe(false);
  });
});
