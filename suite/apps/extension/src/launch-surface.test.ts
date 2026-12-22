import { afterEach, describe, expect, it, vi } from 'vitest';

import { STORAGE_KEYS } from './storage/keys';
import {
  applyStoredLaunchSurface,
  DEFAULT_LAUNCH_SURFACE,
  parseLaunchSurface,
  saveLaunchSurface,
} from './launch-surface';

describe('extension launch surface', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('defaults missing and invalid preferences to the side panel', () => {
    expect(DEFAULT_LAUNCH_SURFACE).toBe('side-panel');
    expect(parseLaunchSurface(undefined)).toBe('side-panel');
    expect(parseLaunchSurface('unknown')).toBe('side-panel');
  });

  it('opens toolbar clicks in the side panel by default', async () => {
    const setPanelBehavior = vi.fn(() => Promise.resolve());
    vi.stubGlobal('chrome', {
      storage: { local: { get: vi.fn(() => Promise.resolve({})) } },
      sidePanel: { setPanelBehavior },
    });

    await applyStoredLaunchSurface();

    expect(setPanelBehavior).toHaveBeenCalledWith({ openPanelOnActionClick: true });
  });

  it('persists popup mode and updates toolbar-click behavior', async () => {
    const set = vi.fn(() => Promise.resolve());
    const setPanelBehavior = vi.fn(() => Promise.resolve());
    vi.stubGlobal('chrome', {
      storage: { local: { set } },
      sidePanel: { setPanelBehavior },
    });

    await saveLaunchSurface('popup');

    expect(set).toHaveBeenCalledWith({ [STORAGE_KEYS.launchSurface]: 'popup' });
    expect(setPanelBehavior).toHaveBeenCalledWith({ openPanelOnActionClick: false });
  });
});
