import { fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useModalFocus } from './useModalFocus';

function Harness({ active, onEscape }: { active: boolean; onEscape: () => void }) {
  const dialog = useRef<HTMLDivElement>(null);
  useModalFocus(dialog, { active, onEscape });
  return (
    <div>
      <button type="button">Behind</button>
      <div ref={dialog} role="dialog">
        <button type="button">First</button>
        <button type="button">Last</button>
      </div>
    </div>
  );
}

describe('useModalFocus', () => {
  it('focuses the dialog, hides the page behind it and restores focus on close', () => {
    const onEscape = vi.fn();
    const { rerender } = render(<Harness active={false} onEscape={onEscape} />);
    const behind = screen.getByText('Behind');
    behind.focus();

    rerender(<Harness active onEscape={onEscape} />);
    expect(screen.getByText('First')).toHaveFocus();
    expect(behind.inert).toBe(true);

    screen.getByText('Last').focus();
    fireEvent.keyDown(screen.getByText('Last'), { key: 'Tab' });
    expect(screen.getByText('First')).toHaveFocus();
    fireEvent.keyDown(screen.getByText('First'), { key: 'Tab', shiftKey: true });
    expect(screen.getByText('Last')).toHaveFocus();

    fireEvent.keyDown(screen.getByText('Last'), { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(1);

    rerender(<Harness active={false} onEscape={onEscape} />);
    expect(behind.inert).toBe(false);
    expect(behind).toHaveFocus();
  });
});
