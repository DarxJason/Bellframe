import {
  DEFAULT_USER_SETTINGS,
  createDemoPublishedWeek,
  createScheduleCache,
  getCurrentWeekStart,
} from '@bellframe/core';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SCHOOL_TIMEZONE } from '../config';
import { STORAGE_KEYS } from '../storage/keys';

import { App } from './App';

function installStorage() {
  const weekStart = getCurrentWeekStart(new Date(), SCHOOL_TIMEZONE);
  const session = new Map<string, unknown>();
  session.set(STORAGE_KEYS.authSession, {
    accessToken: 'test-access', refreshToken: 'test-refresh', expiresAt: Date.now() + 3_600_000,
    tokenType: 'bearer', user: { email: 'student@school.example', emailVerified: true },
    lastAuthenticatedAt: Date.now(), isMock: false,
  });
  const local = new Map<string, unknown>([
    [
      STORAGE_KEYS.scheduleCache,
      createScheduleCache(createDemoPublishedWeek(weekStart), Date.now()),
    ],
    [STORAGE_KEYS.scheduleCacheOwner, 'public@school.example'],
    [STORAGE_KEYS.settings, DEFAULT_USER_SETTINGS],
    [STORAGE_KEYS.personalPeriodNames, DEFAULT_USER_SETTINGS.personalPeriodNames],
  ]);
  const sync = new Map<string, unknown>();
  const area = (values: Map<string, unknown>) => ({
    get: vi.fn((key: string | string[]) => {
      const keys = Array.isArray(key) ? key : [key];
      return Promise.resolve(Object.fromEntries(keys.map((item) => [item, values.get(item)])));
    }),
    set: vi.fn(() => Promise.resolve()),
    remove: vi.fn(() => Promise.resolve()),
  });
  vi.stubGlobal('chrome', {
    storage: {
      local: area(local),
      session: area(session),
      sync: area(sync),
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
  vi.stubGlobal('fetch', vi.fn());
}

describe('lazy non-default popup surfaces', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('switches the home schedule between Upper and Middle School', async () => {
    installStorage();
    render(<App />);
    const toMiddle = await screen.findByRole('button', { name: /Switch to Middle School/ });

    fireEvent.click(toMiddle);

    const toUpper = await screen.findByRole('button', { name: /Switch to Upper School/ });
    const { set } = vi.mocked(chrome.storage.local, true) as unknown as {
      set: ReturnType<typeof vi.fn>;
    };
    await waitFor(() =>
      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({
          [STORAGE_KEYS.settings]: expect.objectContaining({ division: 'ms' }),
        }),
      ),
    );
    fireEvent.click(toUpper);
    await screen.findByRole('button', { name: /Switch to Middle School/ });
  });

  it('loads Widgets, Personalization, and Settings on activation', async () => {
    installStorage();
    render(<App />);
    await screen.findByRole('tab', { name: 'Time' });

    expect(screen.queryByLabelText('Widget')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const previousPanel = screen.getByRole('tabpanel');
    fireEvent.click(screen.getByRole('tab', { name: 'Widgets' }));
    expect(previousPanel).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Widgets' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel').id).toBe('extension-panel-widgets');
    const widgetsLoading = screen.getByText('Loading widgets…').closest('[role="status"]');
    expect(widgetsLoading).toHaveAttribute('aria-busy', 'true');
    await screen.findByLabelText('Widget', undefined, { timeout: 10_000 });
    expect(screen.getByRole('tabpanel').id).toBe('extension-panel-widgets');
    await waitFor(() => expect(document.querySelector('.lightning-widget')).toBeInTheDocument(), {
      timeout: 10_000,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Personalize' }));
    expect(
      await screen.findByRole('heading', { name: 'Personalization' }, { timeout: 10_000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Color scheme' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Liquid Glass' })).not.toBeInTheDocument();

    const settingsButton = screen.getByRole('button', { name: 'Open settings' });
    fireEvent.click(settingsButton);
    const settingsLoading = screen.getByText('Loading settings…').closest('[role="status"]');
    expect(settingsLoading).toHaveAttribute('aria-busy', 'true');
    await screen.findByRole('dialog', { name: 'Settings' });
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(settingsButton).toHaveFocus();
  }, 20_000);
});
