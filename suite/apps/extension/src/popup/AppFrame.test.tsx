import { DEFAULT_USER_SETTINGS } from '@bellframe/core';
import { BottomTabs, BellframeHeader } from '@bellframe/ui';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

describe('critical popup chrome', () => {
  it('keeps four primary tabs and supports keyboard switching', () => {
    const onTabChange = vi.fn();
    render(<BottomTabs activeTab="time" onTabChange={onTabChange} idPrefix="test" />);
    expect(screen.getAllByRole('tab')).toHaveLength(4);
    const timeTab = screen.getByRole('tab', { name: 'Time' });
    expect(timeTab.getAttribute('aria-controls')).toBe('test-panel-time');
    expect(screen.getByRole('tab', { name: 'Schedule' }).getAttribute('aria-controls')).toBeNull();
    fireEvent.keyDown(timeTab, { key: 'ArrowRight' });
    expect(onTabChange).toHaveBeenCalledWith('schedule');
  });

  it('opens settings only through the header gear', () => {
    const onOpen = vi.fn();
    render(<BellframeHeader schoolName="Example Academy" onOpenSettings={onOpen} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    expect(onOpen).toHaveBeenCalledOnce();
    expect(DEFAULT_USER_SETTINGS.defaultTab).toBe('time');
  });
});
