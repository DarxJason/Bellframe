import { DEFAULT_USER_SETTINGS, type UserSettings } from '@bellframe/core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TimeWidgets } from './TimeWidgets';

vi.mock('./preload-widget', () => ({
  preloadWidget: vi.fn(() => Promise.resolve()),
}));

vi.mock('./WidgetContent', () => ({
  WidgetContent: ({ id }: { id: string }) => <div data-testid={`widget-${id}`}>{id}</div>,
}));

function WidgetHarness({
  initial = DEFAULT_USER_SETTINGS,
  onChange = () => undefined,
}: {
  initial?: UserSettings;
  onChange?: (settings: UserSettings) => void;
}) {
  const [settings, setSettings] = useState(initial);
  return (
    <TimeWidgets
      settings={settings}
      quickLinks={[]}
      onSettingsChange={(next) => {
        onChange(next);
        setSettings(next);
      }}
    />
  );
}

const withPinned = (pinned: UserSettings['widgetLayout']['pinned']): UserSettings => ({
  ...DEFAULT_USER_SETTINGS,
  widgetLayout: { ...DEFAULT_USER_SETTINGS.widgetLayout, pinned },
});

describe('Time widgets workspace', () => {
  afterEach(cleanup);

  it('shows an icon-only rail with the pinned widget open and no headings or arrows', () => {
    render(<WidgetHarness />);

    expect(screen.getByRole('complementary', { name: 'Widgets menu' })).toBeVisible();
    expect(screen.getByTestId('widget-lightning-alert')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Always on' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.queryByText('Pin up to 2')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Collapse|Expand/ })).not.toBeInTheDocument();
    for (const button of screen.getAllByRole('button', { pressed: false })) {
      expect(button.textContent).toBe('');
    }
  });

  it('saves the opened widget as the default while Always on is set', () => {
    const onChange = vi.fn();
    render(<WidgetHarness onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Calculator' }));

    expect(onChange.mock.lastCall?.[0].widgetLayout.pinned).toEqual(['calculator']);
    expect(screen.getByTestId('widget-calculator')).toBeVisible();
    expect(screen.queryByTestId('widget-lightning-alert')).not.toBeInTheDocument();
  });

  it('pins nothing when Always on is off and opens widgets as a closable preview', () => {
    const onChange = vi.fn();
    render(<WidgetHarness onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Always on' }));
    expect(onChange.mock.lastCall?.[0].widgetLayout.pinned).toEqual([]);
    expect(screen.getByTestId('widget-lightning-alert')).toBeVisible();

    onChange.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Calculator' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('widget-calculator')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Close Calculator' }));
    expect(document.querySelector('.time-widget-pane')).toBeNull();
    expect(screen.getByRole('complementary', { name: 'Widgets menu' })).toBeVisible();
  });

  it('turning Always on back pins whatever is open', () => {
    const onChange = vi.fn();
    render(<WidgetHarness initial={withPinned([])} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Focus Timer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Always on' }));

    expect(onChange.mock.lastCall?.[0].widgetLayout.pinned).toEqual(['focus-timer']);
  });

  it('shows only the first widget of a legacy two-widget layout', () => {
    render(<WidgetHarness initial={withPinned(['calculator', 'lightning-alert'])} />);

    expect(screen.getByTestId('widget-calculator')).toBeVisible();
    expect(screen.queryByTestId('widget-lightning-alert')).not.toBeInTheDocument();
  });
});
