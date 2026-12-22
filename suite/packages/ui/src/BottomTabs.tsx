import type { KeyboardEvent } from 'react';
import type { BellframeTab } from './types';
import {
  CalendarDaysIcon,
  Clock3Icon,
  LayoutGridIcon,
  PaletteIcon,
  type BellframeIcon,
} from './icons';

export interface BottomTabsProps {
  activeTab: BellframeTab;
  onTabChange?: ((tab: BellframeTab) => void) | undefined;
  onTabIntent?: ((tab: BellframeTab) => void) | undefined;
  idPrefix?: string | undefined;
  className?: string | undefined;
}

const TABS: ReadonlyArray<{ id: BellframeTab; label: string; icon: BellframeIcon }> = [
  { id: 'time', label: 'Time', icon: Clock3Icon },
  { id: 'schedule', label: 'Schedule', icon: CalendarDaysIcon },
  { id: 'widgets', label: 'Widgets', icon: LayoutGridIcon },
  { id: 'personalization', label: 'Personalize', icon: PaletteIcon },
];

function focusTab(event: KeyboardEvent<HTMLButtonElement>, tab: BellframeTab) {
  const tabList = event.currentTarget.closest('[role="tablist"]');
  const target = tabList?.querySelector<HTMLButtonElement>(`[data-bellframe-tab="${tab}"]`);
  target?.focus();
}

export function BottomTabs({
  activeTab,
  onTabChange,
  onTabIntent,
  idPrefix = 'bellframe',
  className = '',
}: BottomTabsProps) {
  return (
    <nav className={`bellframe-tabs ${className}`.trim()} aria-label="Primary">
      <div role="tablist" aria-label="Bellframe sections">
        {TABS.map(({ id, label, icon: Icon }, index) => {
          const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
            let nextIndex: number | null = null;
            if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
            if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length;
            if (event.key === 'Home') nextIndex = 0;
            if (event.key === 'End') nextIndex = TABS.length - 1;
            if (nextIndex === null) return;

            event.preventDefault();
            const nextTab = TABS[nextIndex]?.id;
            if (!nextTab) return;
            onTabIntent?.(nextTab);
            onTabChange?.(nextTab);
            focusTab(event, nextTab);
          };

          return (
            <button
              className="bellframe-tabs__tab"
              type="button"
              role="tab"
              key={id}
              id={`${idPrefix}-tab-${id}`}
              data-bellframe-tab={id}
              aria-controls={activeTab === id ? `${idPrefix}-panel-${id}` : undefined}
              aria-selected={activeTab === id}
              tabIndex={activeTab === id ? 0 : -1}
              onFocus={() => onTabIntent?.(id)}
              onPointerEnter={() => onTabIntent?.(id)}
              onClick={() => onTabChange?.(id)}
              onKeyDown={handleKeyDown}
            >
              <Icon aria-hidden="true" strokeWidth={2} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
