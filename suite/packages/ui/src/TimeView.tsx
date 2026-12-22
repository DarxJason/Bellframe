import type { ScheduleDay, ScheduleEngineResult, UserSettings } from '@bellframe/core';
import type { ReactNode } from 'react';
import { CountdownPanel } from './CountdownPanel';
import { CalendarDaysIcon } from './icons';
import { NextBlockRow } from './NextBlockRow';
import { ScheduleStatusBanner } from './ScheduleStatusBanner';
import { WeekMarkerRow } from './WeekMarkerRow';
import { formatLongDate } from './format';
import type { ScheduleCacheState } from './types';

export interface TimeViewProps {
  day: ScheduleDay;
  week: readonly ScheduleDay[];
  result: ScheduleEngineResult;
  settings: UserSettings;
  todayDate: string;
  cacheState?: ScheduleCacheState | undefined;
  cacheMessage?: string | undefined;
  lastSyncedLabel?: string | undefined;
  onSelectDate?: ((date: string) => void) | undefined;
  className?: string | undefined;
  greeting?: ReactNode;
  /** Replaces the default next-block row. */
  nextSlot?: ReactNode;
}

export function TimeView({
  day,
  week,
  result,
  settings,
  todayDate,
  cacheState = 'live',
  cacheMessage,
  lastSyncedLabel,
  onSelectDate,
  className = '',
  greeting,
  nextSlot,
}: TimeViewProps) {
  return (
    <div className={`bellframe-time-view ${className}`.trim()}>
      {greeting ? <p className="bellframe-time-view__greeting">{greeting}</p> : null}
      <p className="bellframe-time-view__date">
        <CalendarDaysIcon className="bellframe-time-view__date-icon" aria-hidden="true" />
        <span>{formatLongDate(day.date)}</span>
      </p>
      <WeekMarkerRow
        days={week}
        todayDate={todayDate}
        selectedDate={day.date}
        onSelectDate={onSelectDate}
      />
      <ScheduleStatusBanner
        state={cacheState}
        message={cacheMessage}
        lastSyncedLabel={lastSyncedLabel}
      />
      <CountdownPanel result={result} settings={settings} />
      {nextSlot ?? <NextBlockRow block={result.nextBlock} settings={settings} />}
    </div>
  );
}
