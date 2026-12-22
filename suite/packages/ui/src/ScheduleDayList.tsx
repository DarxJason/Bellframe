import type { ScheduleBlock, ScheduleDay, ScheduleEngineResult, UserSettings } from '@bellframe/core';
import { useId, useLayoutEffect, useRef } from 'react';
import type { ScheduleBlockStatus } from './types';
import {
  blockDisplayLabels,
  formatBlockRange,
  formatDuration,
  formatLongDate,
  markerColor,
  readableTextColor,
} from './format';
import {
  CalendarCheckIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleDotIcon,
  Clock3Icon,
  MapPinIcon,
} from './icons';

export interface ScheduleDayListProps {
  day: ScheduleDay;
  result?: ScheduleEngineResult | undefined;
  settings: UserSettings;
  isToday?: boolean | undefined;
  onPreviousDay?: (() => void) | undefined;
  onNextDay?: (() => void) | undefined;
  onToday?: (() => void) | undefined;
  className?: string | undefined;
}

function getBlockStatus(
  block: ScheduleBlock,
  blockIndex: number,
  blocks: readonly ScheduleBlock[],
  result?: ScheduleEngineResult,
): ScheduleBlockStatus {
  if (!result || result.state === 'before-school' || result.state === 'unavailable')
    return 'upcoming';
  if (result.state === 'after-school') return 'completed';
  if (result.currentBlock?.id === block.id) return 'active';

  const currentIndex = blocks.findIndex((candidate) => candidate.id === result.currentBlock?.id);
  if (currentIndex >= 0) return blockIndex < currentIndex ? 'completed' : 'upcoming';

  const previousIndex = blocks.findIndex((candidate) => candidate.id === result.previousBlock?.id);
  if (previousIndex >= 0) return blockIndex <= previousIndex ? 'completed' : 'upcoming';

  return 'upcoming';
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).replaceAll('-', ' ');
}

const STATUS_ICONS = {
  completed: CheckIcon,
  active: CircleDotIcon,
  upcoming: Clock3Icon,
} as const;

function alignCurrentPeriodRow(row: HTMLLIElement): void {
  row.scrollIntoView?.({ block: 'start' });

  const schedule = row.closest<HTMLElement>('.bellframe-schedule');
  const scroller = row.closest<HTMLElement>('.bellframe-popup__body');
  const header = schedule?.querySelector<HTMLElement>('.bellframe-schedule__header');
  if (!scroller || !header) return;

  const overlap = header.getBoundingClientRect().bottom + 4 - row.getBoundingClientRect().top;
  if (overlap > 0) scroller.scrollBy({ top: -overlap });
}

export function ScheduleDayList({
  day,
  result,
  settings,
  isToday = false,
  onPreviousDay,
  onNextDay,
  onToday,
  className = '',
}: ScheduleDayListProps) {
  const headingId = useId();
  const currentPeriodRow = useRef<HTMLLIElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const showNavigation = Boolean(onPreviousDay || onNextDay || onToday);
  const emptyReason =
    day.noSchoolReason ?? day.note ?? 'There are no scheduled blocks for this day.';

  useLayoutEffect(() => {
    if (!isToday || !currentPeriodRow.current) return;
    alignCurrentPeriodRow(currentPeriodRow.current);
  }, [day.date, isToday, result?.currentBlock?.id, result?.nextBlock?.id, result?.state]);

  // Rows snap just below the sticky header, so publish its height for scroll-margin-top.
  useLayoutEffect(() => {
    const section = sectionRef.current;
    const header = section?.querySelector<HTMLElement>('.bellframe-schedule__header');
    if (!section || !header || typeof ResizeObserver === 'undefined') return undefined;
    const update = () =>
      section.style.setProperty('--schedule-header-h', `${header.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  // A mouse-wheel notch (~100px) never matches the row pitch, so native snapping skips every other
  // row. Step exactly one row per notch instead; trackpads keep the native snap.
  useLayoutEffect(() => {
    const section = sectionRef.current;
    const scroller = section?.closest<HTMLElement>('.bellframe-popup__body');
    const header = section?.querySelector<HTMLElement>('.bellframe-schedule__header');
    if (!section || !scroller || !header) return undefined;
    let lockedUntil = 0;
    const onWheel = (event: WheelEvent) => {
      const notch = event.deltaMode === 1 || Math.abs(event.deltaY) >= 100;
      if (!notch || event.ctrlKey || event.deltaY === 0) return;
      event.preventDefault();
      if (event.timeStamp < lockedUntil) return;
      const rows = Array.from(section.querySelectorAll<HTMLElement>('.bellframe-schedule-row'));
      const alignedTop = scroller.getBoundingClientRect().top + header.offsetHeight + 24;
      const down = event.deltaY > 0;
      const target = down
        ? rows.find((row) => row.getBoundingClientRect().top > alignedTop + 2)
        : rows.reverse().find((row) => row.getBoundingClientRect().top < alignedTop - 2);
      const top = target
        ? scroller.scrollTop + target.getBoundingClientRect().top - alignedTop
        : down
          ? scroller.scrollTop
          : 0;
      lockedUntil = event.timeStamp + 180;
      scroller.scrollTo({ top, behavior: 'smooth' });
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, []);

  return (
    <section
      ref={sectionRef}
      className={`bellframe-schedule ${className}`.trim()}
      aria-labelledby={headingId}
    >
      <header className="bellframe-schedule__header">
        {showNavigation ? (
          <div className="bellframe-schedule__controls" aria-label="Schedule date navigation">
            <button
              className="bellframe-icon-button"
              type="button"
              onClick={onPreviousDay}
              disabled={!onPreviousDay}
              aria-label="Previous day"
            >
              <ChevronLeftIcon aria-hidden="true" />
            </button>
            {!isToday && onToday ? (
              <button className="bellframe-schedule__today-button" type="button" onClick={onToday}>
                <CalendarCheckIcon aria-hidden="true" />
                Today
              </button>
            ) : null}
            <button
              className="bellframe-icon-button"
              type="button"
              onClick={onNextDay}
              disabled={!onNextDay}
              aria-label="Next day"
            >
              <ChevronRightIcon aria-hidden="true" />
            </button>
          </div>
        ) : null}
        <div className="bellframe-schedule__title-row">
          <div>
            <h1 id={headingId}>{formatLongDate(day.date)}</h1>
            <p>{day.marker.name}</p>
          </div>
          <span
            className="bellframe-schedule__marker"
            style={{
              backgroundColor: markerColor(day.marker),
              color: readableTextColor(markerColor(day.marker)),
            }}
            aria-label={`${day.marker.name} marker`}
            title={day.marker.description ?? day.marker.name}
          >
            {day.marker.code}
          </span>
        </div>
      </header>

      {day.blocks.length === 0 ? (
        <div className="bellframe-schedule__empty">
          <CalendarCheckIcon aria-hidden="true" />
          <strong>{day.marker.isSchoolDay ? 'Schedule unavailable' : 'No school'}</strong>
          <p>{emptyReason}</p>
        </div>
      ) : (
        <ol className="bellframe-schedule__list">
          {day.blocks.map((block, index) => {
            const status = getBlockStatus(block, index, day.blocks, result);
            const StatusIcon = STATUS_ICONS[status];
            const labels = blockDisplayLabels(block, settings);
            const secondaryLabel = labels.secondary?.trim();
            const showSecondaryLabel =
              secondaryLabel &&
              secondaryLabel.toLocaleLowerCase() !== labels.primary.trim().toLocaleLowerCase();
            const isCurrentPeriodTarget =
              status === 'active' ||
              ((result?.state === 'passing' || result?.state === 'between-blocks') &&
                result.nextBlock?.id === block.id);

            return (
              <li
                className={`bellframe-schedule-row is-${status}`}
                key={block.id}
                ref={isCurrentPeriodTarget ? currentPeriodRow : undefined}
                aria-current={status === 'active' ? 'time' : undefined}
              >
                <span className="bellframe-schedule-row__status" aria-label={titleCase(status)}>
                  <StatusIcon aria-hidden="true" strokeWidth={2.25} />
                </span>
                <span className="bellframe-schedule-row__content">
                  <span className="bellframe-schedule-row__title">
                    <strong>{labels.primary}</strong>
                    <small>{titleCase(block.type)}</small>
                  </span>
                  {showSecondaryLabel ? (
                    <span className="bellframe-schedule-row__secondary">{secondaryLabel}</span>
                  ) : null}
                  <span className="bellframe-schedule-row__meta">
                    <time>{formatBlockRange(block, settings.timeFormat)}</time>
                    <span>{formatDuration(block)}</span>
                    {block.room ? (
                      <span>
                        <MapPinIcon aria-hidden="true" />
                        {block.room}
                      </span>
                    ) : null}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
