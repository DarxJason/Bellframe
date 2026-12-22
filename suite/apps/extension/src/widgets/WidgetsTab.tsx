import type { SchoolQuickLink, UserSettings, WidgetId } from '@bellframe/core';
import { Pin, RefreshCw } from 'lucide-react';
import { useState } from 'react';

import { preloadWidget } from './preload-widget';
import { Select } from '../components/Select';
import { WidgetContent } from './WidgetContent';
import { getWidgetDefinition, WIDGETS } from './registry';

export function WidgetsTab({
  quickLinks,
  settings,
  onSettingsChange,
}: {
  quickLinks: readonly SchoolQuickLink[];
  settings: UserSettings;
  onSettingsChange: (settings: UserSettings) => void;
}) {
  const alwaysOn = settings.widgetLayout.pinned.length > 0;
  const [widget, setWidget] = useState<WidgetId>(settings.widgetLayout.pinned[0] ?? WIDGETS[0]!.id);
  const [refreshToken, setRefreshToken] = useState(0);
  const [widgetBusy, setWidgetBusy] = useState(false);
  const definition = getWidgetDefinition(widget);

  const savePinned = (ids: WidgetId[]) =>
    onSettingsChange({
      ...settings,
      widgetLayout: { ...settings.widgetLayout, pinned: ids },
    });

  return (
    <div className="widgets-tab">
      <header className="personalization-tab__header">
        <div>
          <h1>Widgets</h1>
          <p>Pick a widget and pin it to keep it open.</p>
        </div>
      </header>
      <div className="widget-picker" data-tour="widget-picker">
        <div className="settings-field">
          <Select
            aria-label="Widget"
            value={widget}
            onChange={(value) => {
              const next = value as WidgetId;
              void preloadWidget(next);
              setWidget(next);
              if (alwaysOn) savePinned([next]);
            }}
            options={WIDGETS.map((item) => ({ value: item.id, label: item.label }))}
          />
        </div>
        <button
          className="widget-picker__pin"
          data-tour="widget-pin"
          type="button"
          aria-label="Always on"
          aria-pressed={alwaysOn}
          title="Always on"
          onClick={() => savePinned(alwaysOn ? [] : [widget])}
        >
          <Pin aria-hidden="true" />
        </button>
        {widget === 'lightning-alert' ? (
          <button
            className="widget-picker__refresh"
            type="button"
            aria-label="Refresh Lightning Alert"
            aria-busy={widgetBusy}
            disabled={widgetBusy}
            onClick={() => {
              setWidgetBusy(true);
              setRefreshToken((value) => value + 1);
            }}
          >
            <RefreshCw className={widgetBusy ? 'is-spinning' : ''} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <section className="widget-workspace" aria-label={definition.label}>
        <WidgetContent
          id={widget}
          quickLinks={quickLinks}
          refreshToken={refreshToken}
          onBusyChange={setWidgetBusy}
        />
      </section>
    </div>
  );
}
