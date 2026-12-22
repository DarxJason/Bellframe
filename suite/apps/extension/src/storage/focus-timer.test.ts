import { createFocusTimer, transitionFocusTimer } from '@bellframe/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { clearFallbackStorage } from './chrome-storage';
import { readFocusTimer, scheduleFocusAlarm, writeFocusTimer } from './focus-timer';
import { ALARM_NAMES } from './keys';

describe('persistent focus timer alarms', () => {
  const alarms = {
    clear: vi.fn().mockResolvedValue(true),
    create: vi.fn().mockResolvedValue(undefined),
  };

  beforeEach(() => {
    clearFallbackStorage();
    vi.clearAllMocks();
    vi.stubGlobal('chrome', { alarms });
  });

  it('restores the next phase after the popup was closed and schedules one boundary alarm', async () => {
    const initial = createFocusTimer({ focusDurationSeconds: 60, breakDurationSeconds: 60 }, 1_000);
    const running = transitionFocusTimer(initial, { type: 'start' }, 1_000);
    await writeFocusTimer(running);

    const restored = await readFocusTimer(62_000);
    expect(restored.phase).toBe('break');
    expect(restored.completedSessions).toBe(1);
    await scheduleFocusAlarm(restored);
    expect(alarms.clear).toHaveBeenCalledWith(ALARM_NAMES.focusPhase);
    expect(alarms.create).toHaveBeenCalledTimes(1);
    expect(alarms.create).toHaveBeenCalledWith(
      ALARM_NAMES.focusPhase,
      expect.objectContaining({ when: restored.endsAtMs }),
    );
  });
});
