import type { SchoolQuickLink, UserSettings, WidgetId } from '@bellframe/core';
import { Pin, RefreshCw, X } from 'lucide-react';
import { useState } from 'react';

import { preloadWidget } from './preload-widget';
import { WidgetContent } from './WidgetContent';
import { getWidgetDefinition, WIDGETS } from './registry';

export function TimeWidgets({
  settings,
  quickLinks,
  onSettingsChange,
}: {
  settings: UserSettings;
  quickLinks: readonly SchoolQuickLink[];
  onSettingsChange: (settings: UserSettings) => void;
}) {
  const { widgetLayout } = settings;
  const pinnedId = widgetLayout.pinned[0] ?? null;
  const alwaysOn = pinnedId !== null;
  const [preview, setPreview] = useState<WidgetId | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [busy, setBusy] = useState(false);

  const visibleId = preview ?? pinnedId;
  const definition = visibleId ? getWidgetDefinition(visibleId) : null;

  const savePinned = (pinned: WidgetId[]) =>
    onSettingsChange({ ...settings, widgetLayout: { ...widgetLayout, pinned } });

  // With "Always on" the opened widget is saved as the default; otherwise it is a one-off preview.
  const open = (id: WidgetId) => {
    if (alwaysOn) {
      savePinned([id]);
      setPreview(null);
    } else {
      setPreview(visibleId === id ? null : id);
    }
  };

  const toggleAlwaysOn = () => {
    if (alwaysOn) {
      setPreview(visibleId);
      savePinned([]);
    } else {
      savePinned([visibleId ?? WIDGETS[0]!.id]);
      setPreview(null);
    }
  };

  return (
    <div className="time-widgets" data-has-pane={definition ? 'true' : 'false'}>
      <aside className="widget-drawer" aria-label="Widgets menu" data-tour="widget-rail">
        <button
          className="widget-drawer__always"
          data-tour="widget-always-on"
          type="button"
          aria-label="Always on"
          aria-pressed={alwaysOn}
          title="Always on"
          onClick={toggleAlwaysOn}
        >
          <Pin aria-hidden="true" />
        </button>
        <ul className="widget-drawer__list" data-tour="widget-list">
          {WIDGETS.map(({ id, label, icon: Icon }) => (
            <li key={id}>
              <button
                className="widget-drawer__select"
                type="button"
                aria-label={label}
                aria-pressed={visibleId === id}
                title={label}
                onPointerEnter={() => void preloadWidget(id)}
                onFocus={() => void preloadWidget(id)}
                onClick={() => open(id)}
              >
                <Icon aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {visibleId && definition ? (
        <section className="time-widget-pane" id={`time-widget-${visibleId}`}>
          <header className="time-widget-pane__header">
            <definition.icon aria-hidden="true" />
            <strong>{definition.label}</strong>
            <div className="time-widget-pane__actions">
              {visibleId === 'lightning-alert' ? (
                <button
                  type="button"
                  aria-label="Refresh Lightning Alert"
                  aria-busy={busy}
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    setRefreshToken((value) => value + 1);
                  }}
                >
                  <RefreshCw className={busy ? 'is-spinning' : ''} aria-hidden="true" />
                </button>
              ) : null}
              {preview ? (
                <button
                  type="button"
                  aria-label={`Close ${definition.label}`}
                  onClick={() => setPreview(null)}
                >
                  <X aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </header>
          <div className="time-widget-pane__body">
            <WidgetContent
              id={visibleId}
              quickLinks={quickLinks}
              refreshToken={refreshToken}
              onBusyChange={setBusy}
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}
