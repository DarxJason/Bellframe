import { DEFAULT_USER_SETTINGS, createDemoPublishedWeek, evaluateSchedule } from '@bellframe/core';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { CardsGlance, CardsGreeting, CardsNextBell, CardsPopupHome } from './CardsHome';

// 10:00 AM in New York on a demo school day: Period 2P is in progress.
const demoWeek = createDemoPublishedWeek('2026-10-05').days;
const day = demoWeek.find((item) => item.date === '2026-10-06')!;
const result = evaluateSchedule({
  now: new Date('2026-10-06T14:00:00Z'),
  timezone: 'America/New_York',
  calendarDate: day.date,
  isSchoolDay: day.marker.isSchoolDay,
  blocks: day.blocks,
});

describe('Cards Time screens', () => {
  afterEach(cleanup);

  it('lays the popup out like the sign-in picture: week, glance, next bell, today', () => {
    render(
      <CardsPopupHome
        day={day}
        week={demoWeek}
        todayDate={day.date}
        result={result}
        settings={DEFAULT_USER_SETTINGS}
        greeting="Good morning, Student"
        cacheState="live"
      />,
    );

    expect(document.querySelector('.bellframe-week')).not.toBeNull();
    const glance = screen.getByRole('region', { name: 'Today at a glance' });
    expect(within(glance).getByText('Period 2P').closest('li')).toHaveAttribute(
      'aria-current',
      'time',
    );
    expect(screen.getByRole('region', { name: 'Next bell' })).toHaveTextContent('Period 2P');
    expect(screen.getByLabelText(/until the next bell/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'About today' })).toHaveTextContent('Today is');
  });

  it('shows the next bell card for the side panel', () => {
    render(<CardsNextBell result={result} settings={DEFAULT_USER_SETTINGS} />);

    expect(screen.getByRole('region', { name: 'Next bell' })).toHaveTextContent('Period 3P');
  });

  it('lists what is on now and what is left in the glance card', () => {
    render(<CardsGlance day={day} result={result} settings={DEFAULT_USER_SETTINGS} />);

    const glance = screen.getByRole('region', { name: 'Today at a glance' });
    expect(within(glance).getAllByRole('listitem')[0]).toHaveClass('is-current');
  });

  it('greets with a small salutation over the name', () => {
    render(<CardsGreeting salutation="Good morning" name="Alex" />);

    expect(screen.getByText('Good morning')).toBeInTheDocument();
    expect(screen.getByText('Alex')).toBeInTheDocument();
  });
});
