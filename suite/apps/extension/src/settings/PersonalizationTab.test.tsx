import { DEFAULT_USER_SETTINGS } from '@bellframe/core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PersonalizationTab } from './PersonalizationTab';

afterEach(cleanup);

describe('PersonalizationTab theme styles', () => {
  it('announces preference persistence failures', () => {
    render(
      <PersonalizationTab
        persistenceStatus="error"
        settings={DEFAULT_USER_SETTINGS}
        themes={[]}
        backgroundImage={null}
        onChange={vi.fn()}
        onPersonalPeriodNamesSave={vi.fn()}
        onBackgroundImageChange={vi.fn()}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Couldn’t save changes');
  });

  it('offers color schemes for Neumorphism', () => {
    const onChange = vi.fn();
    render(
      <PersonalizationTab
        persistenceStatus="idle"
        settings={DEFAULT_USER_SETTINGS}
        themes={[]}
        backgroundImage={null}
        onChange={onChange}
        onPersonalPeriodNamesSave={vi.fn()}
        onBackgroundImageChange={vi.fn()}
      />,
    );

    expect(screen.getByRole('radio', { name: 'Neumorphism — Raised controls' })).toBeChecked();
    expect(screen.getByRole('combobox', { name: 'Color scheme' })).toHaveTextContent('Light');
    expect(screen.getByRole('combobox', { name: 'Color scheme' })).toBeEnabled();
    fireEvent.click(screen.getByRole('combobox', { name: 'Color scheme' }));
    expect(screen.getByRole('option', { name: 'Nord' })).toBeVisible();
    expect(screen.getByRole('option', { name: 'Dracula' })).toBeVisible();
    expect(screen.getByRole('option', { name: 'Solarized Dark' })).toBeVisible();
    expect(screen.queryByLabelText('Accent color')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Background color')).not.toBeInTheDocument();
    expect(screen.queryByText('Background image')).not.toBeInTheDocument();
    expect(document.querySelectorAll('.theme-style-option__icon')).toHaveLength(0);
    expect(document.querySelector('.theme-style-option--neo')).not.toBeNull();
    expect(document.querySelector('.theme-style-option--cards')).not.toBeNull();
    expect(document.querySelector('.theme-style-option--glass')).toBeNull();

    fireEvent.click(screen.getByRole('option', { name: 'Dracula' }));
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_USER_SETTINGS, theme: 'dracula' });

    fireEvent.click(screen.getByRole('radio', { name: 'Cards — Frosted glass' }));
    expect(onChange).toHaveBeenCalledWith({
      ...DEFAULT_USER_SETTINGS,
      visualStyle: 'basic',
    });
  });

  it('preserves a dark selection when switching to Neumorphism', () => {
    const onChange = vi.fn();
    const settings = {
      ...DEFAULT_USER_SETTINGS,
      visualStyle: 'basic' as const,
      theme: 'dark',
    };
    render(
      <PersonalizationTab
        persistenceStatus="idle"
        settings={settings}
        themes={[]}
        backgroundImage={null}
        onChange={onChange}
        onPersonalPeriodNamesSave={vi.fn()}
        onBackgroundImageChange={vi.fn()}
      />,
    );

    expect(screen.getByRole('combobox', { name: 'Color scheme' })).toBeEnabled();
    expect(screen.getByRole('combobox', { name: 'Color scheme' })).toHaveTextContent('Dark');

    fireEvent.click(screen.getByRole('radio', { name: 'Neumorphism — Raised controls' }));
    expect(onChange).toHaveBeenCalledWith({
      ...settings,
      visualStyle: 'neo',
    });
  });

  it('offers only Light and Dark for Cards, without personal color pickers', () => {
    const onChange = vi.fn();
    const settings = { ...DEFAULT_USER_SETTINGS, visualStyle: 'basic' as const, theme: 'dracula' };
    render(
      <PersonalizationTab
        persistenceStatus="idle"
        settings={settings}
        themes={[]}
        backgroundImage={null}
        onChange={onChange}
        onPersonalPeriodNamesSave={vi.fn()}
        onBackgroundImageChange={vi.fn()}
      />,
    );

    const selector = screen.getByRole('combobox', { name: 'Color scheme' });
    expect(selector).toHaveTextContent('Light');
    fireEvent.click(selector);
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Light',
      'Dark',
    ]);
    expect(screen.queryByLabelText('Accent color')).toBeNull();
    expect(screen.queryByLabelText('Background color')).toBeNull();

    fireEvent.click(screen.getByRole('option', { name: 'Dark' }));
    expect(onChange).toHaveBeenCalledWith({ ...settings, theme: 'dark' });
  });

  it('keeps the featured color schemes for Neumorphism', () => {
    render(
      <PersonalizationTab
        persistenceStatus="idle"
        settings={{ ...DEFAULT_USER_SETTINGS, visualStyle: 'neo' }}
        themes={[]}
        backgroundImage={null}
        onChange={vi.fn()}
        onPersonalPeriodNamesSave={vi.fn()}
        onBackgroundImageChange={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('combobox', { name: 'Color scheme' }));
    expect(screen.getByRole('option', { name: 'Nord' })).toBeVisible();
    expect(screen.getByRole('option', { name: 'Dracula' })).toBeVisible();
    expect(screen.getByRole('option', { name: 'Solarized Dark' })).toBeVisible();
  });
});
