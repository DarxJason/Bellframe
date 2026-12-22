import { memo, type CSSProperties } from 'react';
import type { ScheduleDay } from '@bellframe/core';
import { formatWeekday, markerColor } from './format';

export interface WeekMarkerRowProps {
  days: readonly ScheduleDay[];
  todayDate: string;
  selectedDate?: string | undefined;
  onSelectDate?: ((date: string) => void) | undefined;
  className?: string | undefined;
}

export const WeekMarkerRow = memo(function WeekMarkerRow({
  days,
  todayDate,
  selectedDate,
  onSelectDate,
  className = '',
}: WeekMarkerRowProps) {
  return (
    <div
      className={`bellframe-week ${className}`.trim()}
      role="group"
      aria-label="Schedule markers for this week"
    >
      <div className="bellframe-week__rail">
        {days.map((day) => {
          const isToday = day.date === todayDate;
          const isSelected = day.date === selectedDate;
          const isLong = day.marker.code.length > 2;
          const markerStyle = {
            '--bellframe-marker-color': markerColor(day.marker),
          } as CSSProperties;
          const content = (
            <>
              <span className="bellframe-week__weekday" aria-hidden="true">
                {formatWeekday(day.date)}
              </span>
              <span
                className={`bellframe-week__marker ${isLong ? 'bellframe-week__marker--long' : ''}`}
                style={markerStyle}
                aria-hidden="true"
              >
                {day.marker.code}
              </span>
              <span className="bellframe-week__today" aria-hidden={!isToday}>
                {isToday ? 'TODAY' : '\u00a0'}
              </span>
            </>
          );
          const label = `${formatWeekday(day.date)}, ${day.marker.name}${isToday ? ', today' : ''}`;

          if (onSelectDate) {
            return (
              <button
                className={`bellframe-week__day ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`.trim()}
                type="button"
                key={day.date}
                onClick={() => onSelectDate(day.date)}
                aria-label={label}
                aria-current={isToday ? 'date' : undefined}
                title={day.marker.description ?? day.marker.name}
              >
                {content}
              </button>
            );
          }

          return (
            <div
              className={`bellframe-week__day ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`.trim()}
              key={day.date}
              role="img"
              aria-label={label}
              aria-current={isToday ? 'date' : undefined}
              title={day.marker.description ?? day.marker.name}
            >
              {content}
            </div>
          );
        })}
      </div>
    </div>
  );
});
