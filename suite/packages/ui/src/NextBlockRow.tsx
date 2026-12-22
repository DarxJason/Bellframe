import type { ScheduleBlock, UserSettings } from '@bellframe/core';
import { memo } from 'react';
import { blockDisplayLabels, formatClockTime } from './format';

export interface NextBlockRowProps {
  block: ScheduleBlock | null;
  settings: UserSettings;
  emptyLabel?: string | undefined;
  className?: string | undefined;
}

export const NextBlockRow = memo(function NextBlockRow({
  block,
  settings,
  emptyLabel = 'No more blocks today',
  className = '',
}: NextBlockRowProps) {
  const labels = block ? blockDisplayLabels(block, settings) : null;

  return (
    <section className={`bellframe-next ${className}`.trim()} aria-label="Next block">
      <span className="bellframe-next__label">Next</span>
      {block ? (
        <>
          <span className="bellframe-next__details">
            <strong>{labels?.primary}</strong>
            {labels?.secondary ? <small>{labels.secondary}</small> : null}
          </span>
          <time className="bellframe-next__time" dateTime={block.startTime}>
            {formatClockTime(block.startTime, settings.timeFormat)}
          </time>
        </>
      ) : (
        <span className="bellframe-next__empty">{emptyLabel}</span>
      )}
    </section>
  );
});
