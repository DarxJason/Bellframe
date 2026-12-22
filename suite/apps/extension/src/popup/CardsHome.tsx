import type { ScheduleBlock, ScheduleDay, ScheduleEngineResult, UserSettings } from '@bellframe/core';
import {
  ScheduleStatusBanner,
  WeekMarkerRow,
  blockDisplayLabels,
  formatBlockRange,
  formatClockTime,
  formatCountdown,
  formatLongDate,
  type ScheduleCacheState,
} from '@bellframe/ui';
import { Bell, BookOpen, CalendarDays, Clock3, Moon, Sun, Sunrise, Utensils } from 'lucide-react';

/* The Cards theme's Time screens, built from the sign-in artwork: the popup repeats the
   full-tab sign-in's app picture (week, glance list, next-bell card, today card) and the side
   panel is the big timer over the sign-in's "Next bell" card. Both are live. */

const DOT_COLORS = ['#7ab8f7', '#b48cf0', '#fdb414', '#5bcf7e'] as const;

type Props = {
  day: ScheduleDay;
  result: ScheduleEngineResult;
  settings: UserSettings;
};

const isListed = (block: ScheduleBlock) => block.type !== 'passing';

/** Blocks before the one in progress (or the next one) are done. */
function completedBefore(result: ScheduleEngineResult, blocks: readonly ScheduleBlock[]): number {
  if (result.state === 'after-school') return blocks.length;
  const anchor = result.currentBlock ?? result.nextBlock;
  return anchor
    ? Math.max(
        0,
        blocks.findIndex((block) => block.id === anchor.id),
      )
    : 0;
}

/** The block the next bell ends or leads into: the one in progress, else the next class. */
function bellTarget(result: ScheduleEngineResult): ScheduleBlock | null {
  const current = result.currentBlock;
  return current && isListed(current) ? current : result.nextBlock;
}

function minutesLabel(secondsRemaining: number | null): string | null {
  if (secondsRemaining === null) return null;
  const total = Math.max(1, Math.ceil(secondsRemaining / 60));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return `in ${total} minute${total === 1 ? '' : 's'}`;
  return minutes === 0 ? `in ${hours} hr` : `in ${hours} hr ${minutes} min`;
}

export function CardsPopupHome({
  day,
  week,
  todayDate,
  result,
  settings,
  greeting,
  cacheState,
  cacheMessage,
  lastSyncedLabel,
}: Props & {
  week: readonly ScheduleDay[];
  todayDate: string;
  greeting?: string | undefined;
  cacheState: ScheduleCacheState;
  cacheMessage?: string | undefined;
  lastSyncedLabel?: string | undefined;
}) {
  const target = bellTarget(result);
  const labels = target ? blockDisplayLabels(target, settings) : null;
  const countdown = formatCountdown(result.secondsRemaining, settings.showSeconds);
  const classes = day.blocks.filter((block) => block.type === 'class').length;

  return (
    <div className="cards-home">
      <header className="cards-home__bar">
        <h1>{greeting ?? 'Today'}</h1>
        <span className="cards-home__date">{formatLongDate(day.date)}</span>
        <span className="cards-home__day">{day.marker.name}</span>
      </header>
      <ScheduleStatusBanner
        state={cacheState}
        message={cacheMessage}
        lastSyncedLabel={lastSyncedLabel}
      />
      <WeekMarkerRow days={week} todayDate={todayDate} selectedDate={day.date} />
      <div className="cards-home__body">
        <CardsGlance day={day} result={result} settings={settings} />
        <div className="cards-home__side">
          <section className="cards-bell" aria-label="Next bell">
            <p className="cards-bell__label">
              <span className="cards-tile">
                <Bell aria-hidden="true" />
              </span>
              Next bell
            </p>
            {countdown ? (
              <p className="cards-bell__time" aria-label={`${countdown} until the next bell`}>
                {countdown}
              </p>
            ) : (
              <p className="cards-bell__status">{result.statusText}</p>
            )}
            {target && labels ? (
              <>
                <p className="cards-bell__period">
                  <b>{labels.primary}</b>
                  {labels.secondary ? ` · ${labels.secondary}` : ''}
                </p>
                <p className="cards-bell__range">{formatBlockRange(target, settings.timeFormat)}</p>
              </>
            ) : null}
          </section>
          <section className="cards-today" aria-label="About today">
            <span className="cards-tile cards-tile--lg">
              <CalendarDays aria-hidden="true" />
            </span>
            <p>
              <small>Today is</small>
              <b>{day.marker.name}</b>
              <small className="cards-muted">
                {classes === 0
                  ? 'No classes today.'
                  : `You have ${classes} ${classes === 1 ? 'class' : 'classes'} today.`}
              </small>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

/** The sign-in's "Next bell" glance card, live. Sits under the side panel's timer. */
export function CardsNextBell({ result, settings }: Omit<Props, 'day'>) {
  const next = result.nextBlock;
  const bellTime = result.currentBlock ? result.currentBlock.endTime : (next?.startTime ?? null);
  const Icon = !next ? Bell : next.type === 'lunch' ? Utensils : BookOpen;
  const nextLabels = next ? blockDisplayLabels(next, settings) : null;

  return (
    <section className="cards-glance__card" aria-label="Next bell">
      <p className="cards-glance__head">
        <span>Next bell</span>
        {bellTime ? (
          <span className="cards-glance__clock">
            <Clock3 aria-hidden="true" />
            {formatClockTime(bellTime, settings.timeFormat)}
          </span>
        ) : null}
      </p>
      <div className="cards-glance__next">
        <span className="cards-glance__icon">
          <Icon aria-hidden="true" />
        </span>
        <p>
          <b>{nextLabels?.primary ?? 'No more bells'}</b>
          <span>{minutesLabel(result.secondsRemaining) ?? result.statusText}</span>
        </p>
      </div>
    </section>
  );
}

/** The sign-in's "Today at a glance" card, live: what is on now and what is left of today. */
export function CardsGlance({ day, result, settings }: Props) {
  const blocks = day.blocks.filter(isListed);
  const done = completedBefore(result, blocks);
  const upcoming = blocks.slice(done);

  return (
    <section className="cards-glance__card" aria-label="Today at a glance">
      <p className="cards-glance__label">Today at a glance</p>
      {upcoming.length === 0 ? (
        <p className="cards-glance__empty">Nothing left today.</p>
      ) : (
        <ul>
          {upcoming.map((block, index) => (
            <li
              key={block.id}
              className={result.currentBlock?.id === block.id ? 'is-current' : undefined}
              aria-current={result.currentBlock?.id === block.id ? 'time' : undefined}
            >
              <time>{formatClockTime(block.startTime, settings.timeFormat)}</time>
              <i style={{ background: DOT_COLORS[(done + index) % DOT_COLORS.length] }} />
              <span>{blockDisplayLabels(block, settings).primary}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Side panel greeting: a time-of-day tile, the salutation small and the name big. */
export function CardsGreeting({ salutation, name }: { salutation: string; name: string }) {
  const Icon = salutation.includes('morning')
    ? Sunrise
    : salutation.includes('evening')
      ? Moon
      : Sun;
  return (
    <>
      <span className="cards-greeting__icon">
        <Icon aria-hidden="true" />
      </span>
      <span className="cards-greeting__text">
        <small>{salutation}</small>
        <b>{name}</b>
      </span>
    </>
  );
}
