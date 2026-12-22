import { DEFAULT_USER_SETTINGS } from '@bellframe/core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { persistLocalSettings } from './settings-persistence';

describe('settings persistence worker handoff', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('hands the complete snapshot to the worker before the popup can close', async () => {
    const settings = {
      ...DEFAULT_USER_SETTINGS,
      visualStyle: 'basic' as const,
      theme: 'dark',
      showSeconds: false,
    };
    const sendMessage = vi.fn().mockResolvedValue({ ok: true, settings });
    vi.stubGlobal('chrome', { runtime: { sendMessage } });

    await expect(persistLocalSettings(settings)).resolves.toEqual(settings);
    expect(sendMessage).toHaveBeenCalledOnce();
    expect(sendMessage.mock.calls[0]?.[0]).toEqual({
      type: 'bellframe:persist-settings:v1',
      operation: 'write',
      settings,
    });
  });
});
