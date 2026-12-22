import type { ScheduleEngineResult, UserSettings } from '@bellframe/core';
import { blockDisplayLabels, formatBlockRange, formatCountdown } from './format';
import { Clock3Icon } from './icons';

export interface CountdownPanelProps {
  result: ScheduleEngineResult;
  settings: UserSettings;
  className?: string | undefined;
}

const ENDING_SOON_SECONDS = 5 * 60;

function normalizeLabel(label: string): string {
  return label.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function getPanelCopy(
  result: ScheduleEngineResult,
  settings: UserSettings,
): {
  heading: string;
  primary: string;
  secondary: string | null;
  countdownSuffix: string;
} {
  if (result.currentBlock?.type === 'passing') {
    const nextLabels = result.nextBlock ? blockDisplayLabels(result.nextBlock, settings) : null;
    return {
      heading: nextLabels ? `Next: ${nextLabels.primary}` : 'No more classes today',
      primary: 'Passing time',
      secondary: nextLabels?.secondary ?? null,
      countdownSuffix: nextLabels ? 'until the next class' : 'remaining',
    };
  }

  if (result.state === 'passing' || result.state === 'between-blocks') {
    const nextLabels = result.nextBlock ? blockDisplayLabels(result.nextBlock, settings) : null;
    return {
      heading: nextLabels ? `Next: ${nextLabels.primary}` : 'Passing time',
      primary: 'Passing time',
      secondary: nextLabels?.secondary ?? null,
      countdownSuffix: nextLabels ? 'until the next class' : 'remaining',
    };
  }

  if (result.currentBlock) {
    const isClass = result.currentBlock.type === 'class';
    const labels = blockDisplayLabels(result.currentBlock, settings);
    return {
      heading: isClass ? 'Current class' : `Current ${result.currentBlock.type}`,
      primary: labels.primary,
      secondary: labels.secondary,
      countdownSuffix: 'remaining',
    };
  }

  if (result.state === 'before-school') {
    const labels = result.nextBlock ? blockDisplayLabels(result.nextBlock, settings) : null;
    return {
      heading: 'School begins in',
      primary: labels?.primary ?? 'School begins soon',
      secondary: labels?.secondary ?? null,
      countdownSuffix: 'until the first bell',
    };
  }

  return {
    heading: 'Schedule status',
    primary: result.statusText,
    secondary: null,
    countdownSuffix: '',
  };
}

export function CountdownPanel({ result, settings, className = '' }: CountdownPanelProps) {
  const copy = getPanelCopy(result, settings);
  const secondary =
    copy.secondary && normalizeLabel(copy.secondary) !== normalizeLabel(copy.primary)
      ? copy.secondary
      : null;
  const countdown = formatCountdown(result.secondsRemaining, settings.showSeconds);
  const rangeBlock =
    result.currentBlock ?? (result.state === 'before-school' ? result.nextBlock : null);
  const progress = Math.round(Math.min(1, Math.max(0, result.progress)) * 100);
  const hasProgress = result.currentBlock !== null && countdown !== null;
  const endingSoon =
    result.currentBlock !== null &&
    result.secondsRemaining !== null &&
    result.secondsRemaining <= ENDING_SOON_SECONDS;

  return (
    <section
      className={`bellframe-countdown ${
        result.state === 'passing' || result.state === 'between-blocks'
          ? 'bellframe-countdown--passing'
          : ''
      } ${countdown ? '' : 'bellframe-countdown--message'} ${className}`.trim()}
      aria-label="Current schedule status"
      data-state={result.state}
      data-ending-soon={endingSoon ? 'true' : undefined}
    >
      <div className="bellframe-countdown__identity">
        <p className="bellframe-countdown__heading">{copy.heading}</p>
        <h1 className="bellframe-countdown__primary">{copy.primary}</h1>
        {secondary ? <p className="bellframe-countdown__secondary">{secondary}</p> : null}
      </div>

      {countdown ? (
        <div className="bellframe-countdown__clock">
          <p
            className="bellframe-countdown__timer"
            key={countdown}
            aria-label={`${countdown} ${copy.countdownSuffix}`}
          >
            {countdown}
          </p>
          <p className="bellframe-countdown__suffix" aria-hidden="true">
            {copy.countdownSuffix}
          </p>
        </div>
      ) : null}

      {rangeBlock || hasProgress ? (
        <div className="bellframe-countdown__details">
          {rangeBlock ? (
            <p className="bellframe-countdown__range">
              <Clock3Icon className="bellframe-countdown__range-icon" aria-hidden="true" />
              <span>{formatBlockRange(rangeBlock, settings.timeFormat)}</span>
            </p>
          ) : null}

          {hasProgress ? (
            <div
              className="bellframe-progress"
              role="progressbar"
              aria-label={`Progress through ${copy.primary}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <span className="bellframe-progress__bar" style={{ width: `${progress}%` }} />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
