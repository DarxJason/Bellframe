import {
  DEFAULT_USER_SETTINGS,
  createDemoPublishedWeek,
  createScheduleCache,
  getCurrentWeekStart,
  type UserSettings,
} from '@bellframe/core';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SCHOOL_TIMEZONE } from '../config';
import { STORAGE_KEYS } from '../storage/keys';
import type { ExtensionSession } from '../auth/types';
import { OPEN_POPUP_MESSAGE } from '../launch-surface';
import { App } from './App';

const email = 'student@school.example';

function session(overrides: Partial<ExtensionSession> = {}): ExtensionSession {
  return {
    accessToken: 'access',
    refreshToken: 'refresh',
    expiresAt: Date.now() + 3_600_000,
    tokenType: 'bearer',
    user: { email, emailVerified: true },
    lastAuthenticatedAt: Date.now(),
    isMock: false,
    ...overrides,
  };
}

function installStorage(
  options: {
    session?: ExtensionSession | null;
    includeCache?: boolean;
    cacheAgeMs?: number;
    delayMs?: number;
    settings?: UserSettings;
    existingFullscreenTab?: { id: number; windowId: number; url: string };
  } = {},
) {
  const weekStart = getCurrentWeekStart(new Date(), SCHOOL_TIMEZONE);
  const local = new Map<string, unknown>();
  const sessionStorage = new Map<string, unknown>();
  if (options.session !== null) {
    sessionStorage.set(STORAGE_KEYS.authSession, options.session ?? session());
  }
  if (options.includeCache !== false) {
    local.set(
      STORAGE_KEYS.scheduleCache,
      createScheduleCache(
        createDemoPublishedWeek(weekStart),
        Date.now() - (options.cacheAgeMs ?? 0),
      ),
    );
    local.set(STORAGE_KEYS.scheduleCacheOwner, 'public@school.example');
  }
  local.set(STORAGE_KEYS.settings, options.settings ?? DEFAULT_USER_SETTINGS);
  local.set(STORAGE_KEYS.personalPeriodNames, DEFAULT_USER_SETTINGS.personalPeriodNames);
  const sync = new Map<string, unknown>();
  const area = (values: Map<string, unknown>) => ({
    get: vi.fn(async (key: string | string[]) => {
      if (options.delayMs) {
        await new Promise((resolve) => setTimeout(resolve, options.delayMs));
      }
      const keys = Array.isArray(key) ? key : [key];
      return Object.fromEntries(keys.map((item) => [item, values.get(item)]));
    }),
    set: vi.fn((items: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(items)) values.set(key, value);
      return Promise.resolve();
    }),
    remove: vi.fn((key: string | string[]) => {
      for (const item of Array.isArray(key) ? key : [key]) values.delete(item);
      return Promise.resolve();
    }),
  });
  const localArea = area(local);
  vi.stubGlobal('chrome', {
    storage: {
      local: localArea,
      session: area(sessionStorage),
      sync: area(sync),
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
    runtime: {
      getURL: vi.fn((path: string) => `chrome-extension://bellframe/${path}`),
      sendMessage: vi.fn(() => Promise.resolve()),
    },
    tabs: {
      create: vi.fn(() => Promise.resolve({})),
      query: vi.fn(() =>
        Promise.resolve(options.existingFullscreenTab ? [options.existingFullscreenTab] : []),
      ),
      update: vi.fn(() => Promise.resolve({})),
      getCurrent: vi.fn(() => Promise.resolve({ id: 99, windowId: 7 })),
      remove: vi.fn(() => Promise.resolve()),
    },
    windows: {
      getCurrent: vi.fn(() => Promise.resolve({ id: 7 })),
      update: vi.fn(() => Promise.resolve({})),
    },
    action: {
      openPopup: vi.fn(() => Promise.resolve()),
    },
    sidePanel: {
      setPanelBehavior: vi.fn(() => Promise.resolve()),
      open: vi.fn(() => Promise.resolve()),
      close: vi.fn(() => Promise.resolve()),
    },
  });
  return { local, localArea, sessionStorage };
}

describe('local-first popup startup', () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
    vi.unstubAllGlobals();
  });

  it('renders a valid public cache without waiting on the network', async () => {
    installStorage({ delayMs: 40 });
    const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal('fetch', fetchMock);

    const view = render(<App />);
    expect(screen.getByText('Checking your account…')).toBeInTheDocument();
    await waitFor(() => expect(view.container.querySelector('.bellframe-countdown')).not.toBeNull());
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requires sign-in when no Chrome session exists', async () => {
    installStorage({ session: null, includeCache: false });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })));

    const view = render(<App />);
    await screen.findByRole('button', { name: 'Continue with Google' });

    expect(view.container.querySelector('.bellframe-countdown')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps fullscreen viewport sizing active while the auth screen is showing', async () => {
    window.history.replaceState(null, '', '/popup.html?fullscreen=1');
    installStorage({ session: null, includeCache: false });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })));

    render(<App />);
    await screen.findByRole('button', { name: 'Continue with Google' });

    expect(document.documentElement).toHaveClass('extension-fullscreen-page');
    expect(document.body).toHaveClass('extension-fullscreen-page');
  });

  it('rejects a stored identity outside the exact school domain', async () => {
    installStorage({
      includeCache: false,
      session: session({
        user: { email: 'student@school.example.attacker.test', emailVerified: true },
      }),
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })));

    const view = render(<App />);
    await screen.findByRole('button', { name: 'Continue with Google' });

    expect(view.container.querySelector('.bellframe-countdown')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps a valid cached schedule usable while offline', async () => {
    installStorage();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        throw new TypeError('offline');
      }),
    );

    const view = render(<App />);
    await waitFor(() => expect(view.container.querySelector('.bellframe-countdown')).not.toBeNull());
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('renders stale cache before starting one asynchronous refresh', async () => {
    installStorage({ cacheAgeMs: 31 * 60_000 });
    let resolveRefresh!: (response: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveRefresh = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const view = render(<App />);
    await waitFor(() => expect(view.container.querySelector('.bellframe-countdown')).not.toBeNull());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument();

    resolveRefresh(new Response(null, { status: 304 }));
  });

  it('shows an immediate loading shell without cache and then accepts a valid live week', async () => {
    installStorage({ includeCache: false });
    const weekStart = getCurrentWeekStart(new Date(), SCHOOL_TIMEZONE);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(createDemoPublishedWeek(weekStart)), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    const view = render(<App />);
    expect(screen.getByText('Checking your account…')).toBeInTheDocument();
    await screen.findByText('Loading schedule…');
    await waitFor(() => expect(view.container.querySelector('.bellframe-countdown')).not.toBeNull());
  });

  it('returns to sign-in after schedule access is definitively denied', async () => {
    installStorage({ includeCache: false });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 403 })));

    const view = render(<App />);
    await screen.findByRole('button', { name: 'Continue with Google' });

    expect(view.container.querySelector('.bellframe-countdown')).toBeNull();
    expect(screen.queryByText('Public schedule access is enabled')).not.toBeInTheDocument();
  });

  it('does not refresh a session with more than a minute remaining', async () => {
    installStorage({ session: session({ expiresAt: Date.now() + 120_000 }) });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const view = render(<App />);
    await waitFor(() => expect(view.container.querySelector('.bellframe-countdown')).not.toBeNull());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('opens the fullscreen timer in a browser tab', async () => {
    installStorage();
    vi.stubGlobal('fetch', vi.fn());
    const closeSpy = vi.spyOn(window, 'close').mockImplementation(() => undefined);

    render(<App />);
    const button = await screen.findByLabelText('Open fullscreen view');
    fireEvent.click(button);

    await waitFor(() =>
      expect(chrome.tabs.create).toHaveBeenCalledWith({
        url: 'chrome-extension://bellframe/popup.html?fullscreen=1&return=popup',
      }),
    );
    expect(closeSpy).toHaveBeenCalled();
  });

  it('opens one-time fullscreen from the side panel and closes the panel', async () => {
    window.history.replaceState(null, '', '/sidepanel.html');
    installStorage();
    vi.stubGlobal('fetch', vi.fn());

    render(<App />);
    fireEvent.click(await screen.findByLabelText('Open fullscreen view'));

    await waitFor(() =>
      expect(chrome.tabs.create).toHaveBeenCalledWith({
        url: 'chrome-extension://bellframe/popup.html?fullscreen=1&return=side-panel',
      }),
    );
    expect(chrome.sidePanel.close).toHaveBeenCalledWith({ windowId: 7 });
  });

  it('keeps normal navigation and settings available in fullscreen', async () => {
    window.history.replaceState(null, '', '/popup.html?fullscreen=1');
    installStorage();
    vi.stubGlobal('fetch', vi.fn());

    const view = render(<App />);

    await screen.findByLabelText('Close fullscreen view');
    expect(screen.getByRole('tab', { name: 'Time' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Schedule' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Widgets' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Personalize' })).toBeVisible();
    expect(view.container.querySelector('.bellframe-time-view__date')).not.toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Personalize' }));
    expect(
      await screen.findByRole('heading', { name: 'Personalization' }, { timeout: 5_000 }),
    ).toBeVisible();

    fireEvent.click(screen.getByLabelText('Open settings'));
    expect(await screen.findByRole('dialog', undefined, { timeout: 5_000 })).toBeVisible();
  });

  it('uses an expanded timer-only workspace in the Chrome side panel', async () => {
    window.history.replaceState(null, '', '/sidepanel.html');
    installStorage();
    vi.stubGlobal('fetch', vi.fn());

    const view = render(<App />);

    await waitFor(() => expect(view.container.querySelector('.bellframe-countdown')).not.toBeNull());
    const shell = view.container.querySelector('.extension-shell');
    const workspace = view.container.querySelector('.time-workspace');
    expect(shell).toHaveClass('extension-shell--side-panel');
    expect(document.documentElement).toHaveClass('extension-side-panel-page');
    expect(workspace?.firstElementChild).toHaveClass('time-workspace__timer');
    expect(workspace?.children).toHaveLength(1);
    expect(view.container.querySelector('.time-widgets')).toBeNull();
    expect(view.container.querySelector('#time-widget-lightning-alert')).toBeNull();
    expect(screen.getByLabelText('Open as popup from now on')).toBeVisible();
  });

  it('switches from the side panel to the popup and saves that launch mode', async () => {
    window.history.replaceState(null, '', '/sidepanel.html');
    const storage = installStorage();
    vi.stubGlobal('fetch', vi.fn());

    render(<App />);
    fireEvent.click(await screen.findByLabelText('Open as popup from now on'));

    await waitFor(() => expect(storage.local.get(STORAGE_KEYS.launchSurface)).toBe('popup'));
    expect(chrome.sidePanel.setPanelBehavior).toHaveBeenCalledWith({
      openPanelOnActionClick: false,
    });
    // The side panel page closes with the panel, so the background worker opens the popup.
    await waitFor(() =>
      expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
        type: OPEN_POPUP_MESSAGE,
        windowId: 7,
      }),
    );
  });

  it('switches from the popup to the side panel and saves that launch mode', async () => {
    const storage = installStorage();
    vi.stubGlobal('fetch', vi.fn());
    const closeSpy = vi.spyOn(window, 'close').mockImplementation(() => undefined);

    render(<App />);
    fireEvent.click(await screen.findByLabelText('Open in side panel from now on'));

    await waitFor(() => expect(storage.local.get(STORAGE_KEYS.launchSurface)).toBe('side-panel'));
    expect(chrome.sidePanel.setPanelBehavior).toHaveBeenCalledWith({
      openPanelOnActionClick: true,
    });
    expect(chrome.sidePanel.open).toHaveBeenCalledWith({ windowId: 7 });
    expect(closeSpy).toHaveBeenCalled();
  });

  it('persists focus mode and replaces the popup with only the countdown', async () => {
    installStorage();
    vi.stubGlobal('fetch', vi.fn());

    const view = render(<App />);
    const button = await screen.findByLabelText('Enter focus mode');
    fireEvent.click(button);

    await screen.findByLabelText('Focus mode time remaining');
    expect(view.container.querySelector('.focus-only-shell__timer')).not.toBeNull();
    expect(screen.queryByText('Bellframe')).toBeNull();
  });

  it('uses the timer-only focus view in fullscreen too', async () => {
    window.history.replaceState(null, '', '/popup.html?fullscreen=1');
    installStorage();
    vi.stubGlobal('fetch', vi.fn());

    const view = render(<App />);

    fireEvent.click(await screen.findByLabelText('Enter focus mode'));
    await screen.findByLabelText('Focus mode time remaining');
    expect(view.container.querySelector('.focus-only-shell__timer')).not.toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Exit focus mode' })).toBeVisible();
    expect(screen.queryByText('Bellframe')).toBeNull();
    expect(chrome.tabs.remove).not.toHaveBeenCalled();
  });

  it('keeps focus inside the side panel without opening another surface', async () => {
    window.history.replaceState(null, '', '/sidepanel.html');
    installStorage();
    vi.stubGlobal('fetch', vi.fn());

    render(<App />);
    fireEvent.click(await screen.findByLabelText('Enter focus mode'));

    await screen.findByLabelText('Focus mode time remaining');
    expect(chrome.tabs.create).not.toHaveBeenCalled();
    expect(chrome.action.openPopup).not.toHaveBeenCalled();
    expect(chrome.sidePanel.open).not.toHaveBeenCalled();
    expect(chrome.sidePanel.close).not.toHaveBeenCalled();
  });

  it('returns from fullscreen to the side panel it came from', async () => {
    window.history.replaceState(null, '', '/popup.html?fullscreen=1');
    installStorage();
    vi.stubGlobal('fetch', vi.fn());

    render(<App />);
    fireEvent.click(await screen.findByLabelText('Close fullscreen view'));

    await waitFor(() => expect(chrome.tabs.remove).toHaveBeenCalledWith(99));
    expect(chrome.sidePanel.open).toHaveBeenCalledWith({ windowId: 7 });
  });

  it('returns from fullscreen to the popup it came from', async () => {
    window.history.replaceState(null, '', '/popup.html?fullscreen=1&return=popup');
    installStorage();
    vi.stubGlobal('fetch', vi.fn());

    render(<App />);
    fireEvent.click(await screen.findByLabelText('Close fullscreen view'));

    await waitFor(() => expect(chrome.tabs.remove).toHaveBeenCalledWith(99));
    expect(chrome.action.openPopup).toHaveBeenCalledWith({ windowId: 7 });
    expect(chrome.sidePanel.open).not.toHaveBeenCalled();
  });

  it('disables launch-mode changes while fullscreen is open', async () => {
    window.history.replaceState(null, '', '/popup.html?fullscreen=1&return=popup');
    installStorage();
    vi.stubGlobal('fetch', vi.fn());

    render(<App />);

    expect(
      await screen.findByLabelText('Launch mode cannot be changed in fullscreen'),
    ).toBeDisabled();
    expect(chrome.action.openPopup).not.toHaveBeenCalled();
    expect(chrome.sidePanel.open).not.toHaveBeenCalled();
  });

  it('does not auto-open fullscreen from the old saved fullscreen setting', async () => {
    installStorage({
      settings: { ...DEFAULT_USER_SETTINGS, fullscreenMode: true },
    });
    vi.stubGlobal('fetch', vi.fn());

    render(<App />);

    await screen.findByLabelText('Open fullscreen view');
    expect(chrome.tabs.create).not.toHaveBeenCalled();
    expect(chrome.tabs.update).not.toHaveBeenCalled();
  });

  it('reuses one existing fullscreen tab and updates its return surface', async () => {
    installStorage({
      existingFullscreenTab: {
        id: 42,
        windowId: 7,
        url: 'chrome-extension://bellframe/popup.html?fullscreen=1&return=side-panel',
      },
    });
    vi.stubGlobal('fetch', vi.fn());
    vi.spyOn(window, 'close').mockImplementation(() => undefined);

    render(<App />);
    fireEvent.click(await screen.findByLabelText('Open fullscreen view'));

    await waitFor(() =>
      expect(chrome.tabs.update).toHaveBeenCalledWith(42, {
        active: true,
        url: 'chrome-extension://bellframe/popup.html?fullscreen=1&return=popup',
      }),
    );
    expect(chrome.windows.update).toHaveBeenCalledWith(7, { focused: true });
    expect(chrome.tabs.create).not.toHaveBeenCalled();
  });
});
