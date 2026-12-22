import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LIGHTNING_DATA_URL, LIGHTNING_WIDGET_URL, LightningWidget } from './LightningWidget';

const lxAlert = {
  hasAlerts: false,
  latitude: 0,
  longitude: 0,
  timeStampUtc: '0001-01-01T00:00:00',
  timeZone: null,
  countdownhours: 0,
  countdownmins: 0,
  countdownsecs: 0,
  underManualAlert: false,
  underManualTestAlert: false,
  statusText: null,
  utilizeCountdownClock: false,
};

function payload(widgetData: object) {
  const body = JSON.stringify([
    {
      Name: 'Example Academy',
      manualAllClearMessage: 'Await confirmation',
      widgetData: {
        hasConnection: 'Up',
        ruleInfo: { latitude: 30.000, longitude: -30.000 },
        ...widgetData,
      },
    },
  ]);
  return `('${body}')`;
}

function stubFetch(text: string) {
  const fetchMock = vi.fn<(url: string) => Promise<Response>>(() =>
    Promise.resolve(new Response(text)),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('Lightning Alert widget', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows the all-clear state from the live feed', async () => {
    const fetchMock = stubFetch(payload({ lxAlert, closestFlash: null }));
    render(<LightningWidget />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading Lightning Alert');

    expect(await screen.findByText('No alert')).toBeVisible();
    expect(screen.getByText('Sensor online')).toBeVisible();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(LIGHTNING_DATA_URL);
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('shows the countdown, last strike and distance for an active alert', async () => {
    stubFetch(
      payload({
        lxAlert: { ...lxAlert, hasAlerts: true },
        closestFlash: {
          latitude: 30.000,
          longitude: -30.000 + 0.0145,
          timeStampUtc: '2026-10-06T18:00:00',
          timeZone: 'EDT',
          countdownhours: 0,
          countdownmins: 29,
          countdownsecs: 30,
        },
      }),
    );
    render(<LightningWidget />);

    expect(await screen.findByText('Active alert')).toBeVisible();
    expect(screen.getByRole('timer')).toHaveTextContent('00Hours29Minutes');
    expect(screen.getByText('2026-10-06 18:00:00 EDT')).toBeVisible();
    expect(screen.getByText('0.9 mi')).toBeVisible();
  });

  it('offers retry and external fallback controls when the feed fails', async () => {
    const create = vi.fn(() => Promise.resolve());
    vi.stubGlobal('chrome', { tabs: { create } });
    const fetchMock = vi.fn(() => Promise.reject(new Error('offline')));
    vi.stubGlobal('fetch', fetchMock);
    render(<LightningWidget />);

    expect(await screen.findByRole('alert')).toHaveTextContent('taking too long');
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(create).toHaveBeenCalledWith({ url: LIGHTNING_WIDGET_URL });

    await act(() => fireEvent.click(screen.getByRole('button', { name: 'Retry' })));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
