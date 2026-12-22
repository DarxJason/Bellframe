// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_USER_SETTINGS,
  type DayMarker,
  type ScheduleBlock,
  type ScheduleDay,
  type ScheduleEngineResult,
  type UserSettings,
} from '@bellframe/core';
import { BottomTabs } from './BottomTabs';
import { CountdownPanel } from './CountdownPanel';
import { PopupPreview } from './PopupPreview';
import { ScheduleDayList } from './ScheduleDayList';
import { WeekMarkerRow } from './WeekMarkerRow';

afterEach(cleanup);

const settings: UserSettings = {
  ...DEFAULT_USER_SETTINGS,
  theme: 'light',
  timeFormat: '12h',
  showSeconds: true,
  reducedMotion: false,
  defaultTab: 'time',
  autoRefresh: true,
  notifications: {
    enabled: false,
    beforeBlockEndMinutes: 5,
    passingPeriod: false,
    upcomingBlockMinutes: 5,
  },
};

const personalizedSettings: UserSettings = {
  ...settings,
  personalPeriodNames: {
    ...settings.personalPeriodNames,
    '2': 'World Literature',
  },
};

const english: ScheduleBlock = {
  id: 'english',
  name: 'English 10',
  period: '2',
  type: 'class',
  startTime: '09:00',
  endTime: '09:45',
  room: '204',
  sortOrder: 0,
};

const assembly: ScheduleBlock = {
  id: 'assembly',
  name: 'Break / Assembly',
  type: 'assembly',
  startTime: '09:50',
  endTime: '10:20',
  sortOrder: 1,
};

const activeResult: ScheduleEngineResult = {
  state: 'active-block',
  currentBlock: english,
  previousBlock: null,
  nextBlock: assembly,
  secondsRemaining: 1421,
  progress: 0.47,
  statusText: 'English 10 is in progress',
  warnings: [],
};

const marker: DayMarker = {
  id: 'marker-a',
  code: 'A',
  name: 'A Day',
  color: '#0878f9',
  isSchoolDay: true,
  isActive: true,
};

function makeDay(date: string, dayMarker: DayMarker = marker): ScheduleDay {
  return {
    date,
    marker: dayMarker,
    blocks: [english, assembly],
  };
}

const week = [
  makeDay('2026-07-13'),
  makeDay('2026-07-14'),
  makeDay('2026-07-15'),
  makeDay('2026-07-16'),
  makeDay('2026-07-17'),
  makeDay('2026-07-18'),
  makeDay('2026-07-19'),
];

describe('CountdownPanel', () => {
  it('makes the non-negative countdown prominent without announcing every tick', () => {
    const { container } = render(<CountdownPanel result={activeResult} settings={settings} />);

    expect(screen.getByText('23:41').classList.contains('bellframe-countdown__timer')).toBe(true);
    expect(screen.getByText('English 10')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('47');
    expect(container.querySelector('[aria-live]')).toBeNull();
  });

  it('clamps a negative remaining value to zero', () => {
    render(
      <CountdownPanel result={{ ...activeResult, secondsRemaining: -4 }} settings={settings} />,
    );

    expect(screen.getByText('00:00')).toBeTruthy();
  });

  it('shows a personal class name while retaining official period metadata', () => {
    render(<CountdownPanel result={activeResult} settings={personalizedSettings} />);

    expect(screen.getByText('World Literature')).toBeTruthy();
    expect(screen.getByText('English 10 · Period 2')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-label')).toBe(
      'Progress through World Literature',
    );
  });

  it('falls back to the official name when the personal name is empty', () => {
    render(<CountdownPanel result={activeResult} settings={settings} />);

    expect(screen.getByText('English 10')).toBeTruthy();
    expect(screen.queryByText('World Literature')).toBeNull();
  });

  it('does not duplicate a custom name that matches the official name', () => {
    render(
      <CountdownPanel
        result={activeResult}
        settings={{
          ...settings,
          personalPeriodNames: {
            ...settings.personalPeriodNames,
            '2': 'English 10',
          },
        }}
      />,
    );

    expect(screen.getByText('English 10')).toBeTruthy();
    expect(screen.getByText('Period 2')).toBeTruthy();
    expect(screen.queryByText('English 10 · Period 2')).toBeNull();
  });

  it('does not repeat a period label when the official name already matches it', () => {
    render(
      <CountdownPanel
        result={{
          ...activeResult,
          currentBlock: {
            ...english,
            id: 'period-6p',
            name: 'Period 6P',
            period: '6P',
          },
        }}
        settings={settings}
      />,
    );

    expect(screen.getAllByText('Period 6P')).toHaveLength(1);
    expect(
      screen.queryByText('Period 6P', { selector: '.bellframe-countdown__secondary' }),
    ).toBeNull();
  });

  it('shows inferred gaps as passing time to the real next class', () => {
    render(
      <CountdownPanel
        result={{
          ...activeResult,
          state: 'between-blocks',
          currentBlock: null,
          nextBlock: english,
          secondsRemaining: 240,
          progress: 0.33,
          statusText: 'Passing time until English 10',
        }}
        settings={personalizedSettings}
      />,
    );

    expect(screen.getByText('Passing time')).toBeTruthy();
    expect(screen.getByText('Next: World Literature')).toBeTruthy();
    expect(screen.getByText('04:00')).toBeTruthy();
    expect(screen.getByText('until the next class')).toBeTruthy();
  });

  it('makes passing time the main label instead of the next class', () => {
    render(
      <CountdownPanel
        result={{
          ...activeResult,
          state: 'passing',
          currentBlock: { ...assembly, id: 'passing', name: 'Passing', type: 'passing' },
          nextBlock: english,
          secondsRemaining: 120,
          progress: 0.5,
          statusText: 'Passing time',
        }}
        settings={personalizedSettings}
      />,
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Passing time');
    expect(screen.getByText('Next: World Literature')).toBeTruthy();
  });
});

describe('WeekMarkerRow', () => {
  it('labels today in text and keeps long custom marker codes accessible', () => {
    const testingDay = makeDay('2026-07-14', {
      ...marker,
      id: 'marker-testing',
      code: 'Testing',
      name: 'Testing Day',
    });

    render(
      <WeekMarkerRow
        days={[week[0] as ScheduleDay, testingDay, ...week.slice(2)]}
        todayDate="2026-07-14"
      />,
    );

    expect(screen.getByText('TODAY')).toBeTruthy();
    expect(screen.getByLabelText('TUE, Testing Day, today').getAttribute('aria-current')).toBe(
      'date',
    );
    expect(screen.getByText('Testing').classList.contains('bellframe-week__marker--long')).toBe(true);
  });
});

describe('BottomTabs', () => {
  it('supports the tab arrow-key pattern', () => {
    const onTabChange = vi.fn();
    const onTabIntent = vi.fn();
    render(<BottomTabs activeTab="time" onTabChange={onTabChange} onTabIntent={onTabIntent} />);

    const timeTab = screen.getByRole('tab', { name: 'Time' });
    const scheduleTab = screen.getByRole('tab', { name: 'Schedule' });
    timeTab.focus();
    fireEvent.keyDown(timeTab, { key: 'ArrowRight' });

    expect(onTabChange).toHaveBeenCalledWith('schedule');
    expect(onTabIntent).toHaveBeenCalledWith('schedule');
    expect(document.activeElement).toBe(scheduleTab);
  });

  it('announces pointer intent before a tab is selected', () => {
    const onTabIntent = vi.fn();
    render(<BottomTabs activeTab="time" onTabIntent={onTabIntent} />);

    fireEvent.pointerEnter(screen.getByRole('tab', { name: 'Widgets' }));

    expect(onTabIntent).toHaveBeenCalledWith('widgets');
  });
});

describe('schedule compositions', () => {
  it('marks the current schedule row using text, icon, and aria-current', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(
      <ScheduleDayList day={makeDay('2026-07-14')} result={activeResult} settings={settings} />,
    );

    expect(screen.getByText('English 10').closest('li')?.getAttribute('aria-current')).toBe('time');
    expect(screen.getByLabelText('Active')).toBeTruthy();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('scrolls today so the active row starts at the top of the schedule panel', () => {
    const scrollIntoView = vi.fn();
    const scrollBy = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    Element.prototype.getBoundingClientRect = vi.fn(function (this: Element) {
      if (this.classList.contains('bellframe-schedule__header')) {
        return { top: 50, bottom: 150, height: 100 } as DOMRect;
      }
      if (this.classList.contains('bellframe-schedule-row') && this.classList.contains('is-active')) {
        return { top: 100, bottom: 178, height: 78 } as DOMRect;
      }
      return { top: 0, bottom: 0, height: 0 } as DOMRect;
    });
    HTMLElement.prototype.scrollBy = scrollBy;

    render(
      <main className="bellframe-popup__body">
        <ScheduleDayList
          day={makeDay('2026-07-14')}
          result={activeResult}
          settings={settings}
          isToday
        />
      </main>,
    );

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    expect(scrollBy).toHaveBeenCalledWith({ top: -54 });
  });

  it('scrolls to the next class when the schedule opens during passing time', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    render(
      <main className="bellframe-popup__body">
        <ScheduleDayList
          day={makeDay('2026-07-14')}
          result={{
            ...activeResult,
            state: 'between-blocks',
            currentBlock: null,
            previousBlock: english,
            nextBlock: assembly,
            secondsRemaining: 240,
            statusText: 'Passing time until Break / Assembly',
          }}
          settings={settings}
          isToday
        />
      </main>,
    );

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
  });

  it('uses personal names in the schedule list without renaming ambiguous or non-class blocks', () => {
    const ambiguous: ScheduleBlock = {
      ...english,
      id: 'combined-class',
      name: 'Combined periods',
      period: '2/3',
      sortOrder: 1,
    };
    const lunch: ScheduleBlock = {
      ...english,
      id: 'lunch-period',
      name: 'Shared lunch',
      period: '2',
      type: 'lunch',
      sortOrder: 2,
    };
    const day = { ...makeDay('2026-07-14'), blocks: [english, ambiguous, lunch] };

    render(<ScheduleDayList day={day} settings={personalizedSettings} />);

    expect(screen.getByText('World Literature')).toBeTruthy();
    expect(screen.getByText('English 10 · Period 2')).toBeTruthy();
    expect(screen.getByText('Combined periods')).toBeTruthy();
    expect(screen.getByText('Shared lunch')).toBeTruthy();
    expect(screen.getAllByText('World Literature')).toHaveLength(1);
  });

  it('wires the popup tab panel to the selected tab', () => {
    render(
      <PopupPreview
        day={makeDay('2026-07-14')}
        week={week}
        result={activeResult}
        settings={settings}
        todayDate="2026-07-14"
      />,
    );

    const selectedTab = screen.getByRole('tab', { name: 'Time' });
    const panel = screen.getByRole('tabpanel');
    expect(selectedTab.getAttribute('aria-selected')).toBe('true');
    expect(panel.getAttribute('aria-labelledby')).toBe(selectedTab.id);
    expect(selectedTab.getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.getAttribute('data-motion-direction')).toBe('forward');
    expect(document.getElementById(selectedTab.getAttribute('aria-controls') ?? '')).toBe(panel);
  });

  it('preserves the unchanged admin preview toolsContent contract', () => {
    render(
      <PopupPreview
        day={makeDay('2026-07-14')}
        week={week}
        result={activeResult}
        settings={settings}
        todayDate="2026-07-14"
        activeTab="widgets"
        toolsContent={<div>Existing admin house points</div>}
      />,
    );
    expect(screen.getByText('Existing admin house points')).toBeTruthy();
  });
});
