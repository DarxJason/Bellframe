import type { AdminData, CalendarDay } from './model';
import { addDays, dateKey, parseDateKey } from './model';

export function dateRange(start: string, end: string): string[] | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end)
    return null;
  if (dateKey(parseDateKey(start)) !== start || dateKey(parseDateKey(end)) !== end) return null;
  const dates: string[] = [];
  // Calendar arithmetic, not elapsed hours: a school date may span 23/25 hours.
  for (let date = parseDateKey(start); dateKey(date) <= end; date = addDays(date, 1)) {
    dates.push(dateKey(date));
    if (dates.length > 366) return null;
  }
  return dates;
}

export function assignRange(
  current: AdminData,
  dates: string[],
  markerId: string,
  template: string,
): AdminData {
  const marker = current.markers.find((item) => item.id === markerId && item.isActive);
  if (!marker) return current;
  const days = new Map(current.calendar.map((day) => [day.date, day]));
  for (const date of dates) {
    const existing = days.get(date);
    const next: CalendarDay = { ...existing, date, markerId, draftState: 'draft' };
    if (!marker.isSchoolDay) {
      next.templateId = undefined;
      next.overrideBlocks = undefined;
      next.noSchoolReason = existing?.noSchoolReason || 'No school';
    } else if (template !== 'keep') {
      next.templateId = template || undefined;
      next.overrideBlocks = undefined;
    }
    days.set(date, next);
  }
  return { ...current, calendar: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)) };
}
