import type { ScheduleBlock, ScheduleDay } from '@bellframe/core';

export type BellframeTab = 'time' | 'schedule' | 'widgets' | 'personalization';

export type ScheduleCacheState = 'live' | 'cached' | 'offline' | 'stale' | 'syncing' | 'error';

export type ScheduleBlockStatus = 'completed' | 'active' | 'upcoming';

export interface WeekDayItem {
  day: ScheduleDay;
  weekdayLabel?: string | undefined;
}

export interface NextBlockDetails {
  block: ScheduleBlock;
  startsAt: string;
}
