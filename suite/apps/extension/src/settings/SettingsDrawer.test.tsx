import { createDemoPublishedWeek, getCurrentWeekStart } from '@bellframe/core';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SCHOOL_TIMEZONE } from '../config';
import { SettingsDrawer, type SettingsDrawerProps } from './SettingsDrawer';

const noop = vi.fn();
const resetNoop = vi.fn(() => Promise.resolve());

function renderDrawer({
  onReset = resetNoop,
  onBackgroundImageChange = noop,
  accountEmail = '',
  onSignOut = noop,
}: {
  onReset?: () => Promise<void>;
  onBackgroundImageChange?: SettingsDrawerProps['onBackgroundImageChange'];
  accountEmail?: string;
  onSignOut?: () => void;
} = {}) {
  const week = createDemoPublishedWeek(getCurrentWeekStart(new Date(), SCHOOL_TIMEZONE));
  return render(
    <>
      <button aria-label="Open settings">Open</button>
      <SettingsDrawer
        open
        schedule={{
          data: week,
          source: 'cache',
          fetchedAt: Date.now(),
          stale: false,
        }}
        refreshing={false}
        onBackgroundImageChange={onBackgroundImageChange}
        onRefresh={noop}
        onReset={onReset}
        onClose={noop}
        accountEmail={accountEmail}
        onSignOut={onSignOut}
      />
    </>,
  );
}

describe('SettingsDrawer', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows schedule status without account controls', () => {
    renderDrawer();
    expect(screen.getByRole('button', { name: 'Refresh schedule' })).toBeInTheDocument();
    expect(screen.queryByText('Account')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });

  it('closes with Escape', () => {
    renderDrawer();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(noop).toHaveBeenCalled();
  });

  it('offers sign-out separately from the device settings reset', () => {
    const onSignOut = vi.fn();
    renderDrawer({ accountEmail: 'student@school.example', onSignOut });
    expect(screen.getByText('student@school.example')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(onSignOut).toHaveBeenCalledOnce();
    expect(resetNoop).not.toHaveBeenCalled();
    expect(noop).not.toHaveBeenCalled();
  });

  it('shows reset progress and waits for persistence before clearing the background', async () => {
    let finishReset!: () => void;
    const onReset = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishReset = resolve;
        }),
    );
    const onBackgroundImageChange = vi.fn();
    renderDrawer({ onReset, onBackgroundImageChange });

    fireEvent.click(screen.getByRole('button', { name: 'Reset settings' }));
    expect(screen.getByRole('button', { name: 'Resetting…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Refresh schedule' })).toBeDisabled();
    expect(onBackgroundImageChange).not.toHaveBeenCalled();

    await act(async () => {
      finishReset();
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Reset settings' })).toBeEnabled(),
    );
    expect(onBackgroundImageChange).toHaveBeenCalledWith(null);
  });
});
