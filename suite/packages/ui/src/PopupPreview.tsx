import { useId } from 'react';
import type { ReactNode } from 'react';
import { resolveVisualStyleTheme } from '@bellframe/core';
import type { ScheduleDay, ScheduleEngineResult, UserSettings } from '@bellframe/core';
import { BottomTabs } from './BottomTabs';
import { ScheduleDayList } from './ScheduleDayList';
import { BellframeHeader } from './BellframeHeader';
import { TimeView } from './TimeView';
import type { ScheduleCacheState, BellframeTab } from './types';
import { LayoutGridIcon, PaletteIcon } from './icons';

export interface PopupPreviewProps {
  day: ScheduleDay;
  week: readonly ScheduleDay[];
  result: ScheduleEngineResult;
  settings: UserSettings;
  todayDate: string;
  activeTab?: BellframeTab | undefined;
  schoolName?: string | undefined;
  cacheState?: ScheduleCacheState | undefined;
  cacheMessage?: string | undefined;
  lastSyncedLabel?: string | undefined;
  widgetsContent?: ReactNode | undefined;
  toolsContent?: ReactNode | undefined;
  personalizationContent?: ReactNode | undefined;
  onTabChange?: ((tab: BellframeTab) => void) | undefined;
  onOpenSettings?: (() => void) | undefined;
  onSelectDate?: ((date: string) => void) | undefined;
  onPreviousDay?: (() => void) | undefined;
  onNextDay?: (() => void) | undefined;
  onToday?: (() => void) | undefined;
  className?: string | undefined;
}

export function PopupPreview({
  day,
  week,
  result,
  settings,
  todayDate,
  activeTab = 'time',
  schoolName = 'Example Academy',
  cacheState = 'live',
  cacheMessage,
  lastSyncedLabel,
  widgetsContent,
  toolsContent,
  personalizationContent,
  onTabChange,
  onOpenSettings,
  onSelectDate,
  onPreviousDay,
  onNextDay,
  onToday,
  className = '',
}: PopupPreviewProps) {
  const id = useId();
  const panelId = `${id}-panel-${activeTab}`;

  let content: ReactNode;
  if (activeTab === 'schedule') {
    content = (
      <ScheduleDayList
        day={day}
        result={result}
        settings={settings}
        isToday={day.date === todayDate}
        onPreviousDay={onPreviousDay}
        onNextDay={onNextDay}
        onToday={onToday}
      />
    );
  } else if (activeTab === 'widgets') {
    // Keep the existing admin preview caller compatible with the renamed tab.
    content = widgetsContent ?? toolsContent ?? (
      <div className="bellframe-widgets-placeholder">
        <LayoutGridIcon aria-hidden="true" />
        <strong>School widgets</strong>
        <p>Choose Lightning Alert, a calculator, focus timer, converter, or House Points.</p>
      </div>
    );
  } else if (activeTab === 'personalization') {
    content = personalizationContent ?? (
      <div className="bellframe-widgets-placeholder">
        <PaletteIcon aria-hidden="true" />
        <strong>Personalization</strong>
        <p>Choose a theme, colors, background, class names, and popup preferences.</p>
      </div>
    );
  } else {
    content = (
      <TimeView
        day={day}
        week={week}
        result={result}
        settings={settings}
        todayDate={todayDate}
        cacheState={cacheState}
        cacheMessage={cacheMessage}
        lastSyncedLabel={lastSyncedLabel}
        onSelectDate={onSelectDate}
      />
    );
  }

  return (
    <section
      className={`bellframe-root bellframe-popup ${className}`.trim()}
      data-theme={resolveVisualStyleTheme(settings)}
      data-visual-style={settings.visualStyle}
      data-reduced-motion={settings.reducedMotion ? 'true' : 'false'}
      aria-label="Bellframe popup preview"
    >
      <BellframeHeader schoolName={schoolName} onOpenSettings={onOpenSettings} />
      <main
        className="bellframe-popup__body"
        key={activeTab}
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${id}-tab-${activeTab}`}
        data-motion-direction="forward"
        tabIndex={0}
      >
        {content}
      </main>
      <BottomTabs activeTab={activeTab} onTabChange={onTabChange} idPrefix={id} />
    </section>
  );
}
