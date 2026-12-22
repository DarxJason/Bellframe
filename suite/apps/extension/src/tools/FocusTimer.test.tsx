import { createFocusTimer, transitionFocusTimer, type FocusTimerState } from '@bellframe/core';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FocusTimer } from './FocusTimer';

const storage = vi.hoisted(() => ({
  readFocusTimer: vi.fn(),
  restoreAndPersistFocusTimer: vi.fn(),
  updateFocusTimer: vi.fn(),
}));

vi.mock('../storage/focus-timer', () => storage);

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe('FocusTimer pending actions', () => {
  beforeEach(() => {
    const timer = createFocusTimer();
    storage.readFocusTimer.mockResolvedValue(timer);
    storage.restoreAndPersistFocusTimer.mockResolvedValue(timer);
    storage.updateFocusTimer.mockReset();
  });

  afterEach(cleanup);

  it('marks storage actions busy and disables conflicting controls until completion', async () => {
    const pending = deferred<FocusTimerState>();
    storage.updateFocusTimer.mockReturnValueOnce(pending.promise);
    render(<FocusTimer />);
    await waitFor(() => expect(storage.readFocusTimer).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Start' }));

    expect(screen.getByRole('button', { name: 'Starting…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    expect(screen.getByRole('group', { name: 'Durations' })).toBeDisabled();
    expect(screen.getByRole('region', { name: 'Focus timer' })).toHaveAttribute(
      'aria-busy',
      'true',
    );

    await act(async () => {
      pending.resolve(transitionFocusTimer(createFocusTimer(), { type: 'start' }, Date.now()));
      await pending.promise;
    });

    expect(screen.getByRole('button', { name: 'Pause' })).toBeEnabled();
    expect(screen.getByRole('region', { name: 'Focus timer' })).toHaveAttribute(
      'aria-busy',
      'false',
    );
  });
});
