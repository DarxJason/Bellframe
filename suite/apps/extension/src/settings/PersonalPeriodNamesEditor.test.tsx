import { DEFAULT_USER_SETTINGS } from '@bellframe/core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PersonalPeriodNamesEditor } from './PersonalPeriodNamesEditor';

afterEach(cleanup);

describe('PersonalPeriodNamesEditor', () => {
  it('keeps spaces in a multi-word class name while autosaving', () => {
    function ControlledEditor() {
      const [names, setNames] = useState({ ...DEFAULT_USER_SETTINGS.personalPeriodNames });
      return <PersonalPeriodNamesEditor names={names} onSave={setNames} />;
    }

    render(<ControlledEditor />);
    const periodOne = screen.getByRole('textbox', {
      name: 'Personal name for period 1',
    });

    fireEvent.focus(periodOne);
    fireEvent.change(periodOne, { target: { value: 'AP' } });
    fireEvent.change(periodOne, { target: { value: 'AP ' } });
    expect(periodOne).toHaveValue('AP ');

    fireEvent.change(periodOne, { target: { value: 'AP Biology' } });
    expect(periodOne).toHaveValue('AP Biology');

    fireEvent.change(periodOne, { target: { value: 'AP Biology ' } });
    expect(periodOne).toHaveValue('AP Biology ');
    fireEvent.blur(periodOne);
    expect(periodOne).toHaveValue('AP Biology');
  });

  it('automatically saves each of the seven class names', () => {
    const onSave = vi.fn();
    render(
      <PersonalPeriodNamesEditor
        names={DEFAULT_USER_SETTINGS.personalPeriodNames}
        onSave={onSave}
      />,
    );

    expect(screen.getAllByRole('textbox')).toHaveLength(7);
    const periodOne = screen.getByRole('textbox', {
      name: 'Personal name for period 1',
    });
    expect(screen.getByText('Changes save automatically.')).toBeVisible();

    fireEvent.change(periodOne, { target: { value: 'Biology' } });
    expect(onSave).toHaveBeenCalledOnce();
    expect(onSave.mock.calls[0]?.[0]).toEqual({
      ...DEFAULT_USER_SETTINGS.personalPeriodNames,
      '1': 'Biology',
    });
  });

  it('accepts clearing a name and reflects settings reset while open', () => {
    const onSave = vi.fn();
    const savedNames = { ...DEFAULT_USER_SETTINGS.personalPeriodNames, '3': 'Studio Art' };
    const { rerender } = render(<PersonalPeriodNamesEditor names={savedNames} onSave={onSave} />);
    const periodThree = screen.getByRole('textbox', {
      name: 'Personal name for period 3',
    });

    fireEvent.change(periodThree, { target: { value: '' } });
    expect(onSave.mock.calls[0]?.[0]['3']).toBe('');

    rerender(
      <PersonalPeriodNamesEditor
        names={{ ...DEFAULT_USER_SETTINGS.personalPeriodNames }}
        onSave={onSave}
      />,
    );
    expect((periodThree as HTMLInputElement).value).toBe('');
  });
});
