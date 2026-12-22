import { DEFAULT_USER_SETTINGS } from '@bellframe/core';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WidgetsTab } from './WidgetsTab';

describe('Widgets tab', () => {
  afterEach(cleanup);

  it('lists Lightning first and renders the initial Lightning tool', async () => {
    render(
      <WidgetsTab quickLinks={[]} settings={DEFAULT_USER_SETTINGS} onSettingsChange={vi.fn()} />,
    );

    await act(() => vi.dynamicImportSettled());

    expect(screen.getByRole('combobox', { name: 'Widget' })).toHaveTextContent('Lightning Alert');
    fireEvent.click(screen.getByRole('combobox', { name: 'Widget' }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Lightning Alert',
      'Calculator',
      'Grade Calculator',
      'Focus Timer',
      'Unit Converter',
      'House Points',
    ]);
    expect(document.querySelector('.lightning-widget')).toBeVisible();
  });

  it.each([
    ['Calculator', 'Calculator'],
    ['Grade Calculator', 'Grade calculator'],
    ['Focus Timer', 'Focus timer'],
    ['Unit Converter', 'Unit converter'],
    ['House Points', 'House points'],
  ] as const)('loads the %s utility', async (label, heading) => {
    render(
      <WidgetsTab quickLinks={[]} settings={DEFAULT_USER_SETTINGS} onSettingsChange={vi.fn()} />,
    );
    const picker = screen.getByRole('combobox', { name: 'Widget' });

    fireEvent.click(picker);
    fireEvent.click(screen.getByRole('option', { name: label }));
    await act(() => vi.dynamicImportSettled());
    expect(screen.getByRole('heading', { name: heading })).toBeVisible();
  });
});
