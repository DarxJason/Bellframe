import {
  FEATURED_COLOR_SCHEMES,
  type ExtensionTheme,
  type PersonalPeriodNames,
  type UserSettings,
} from '@bellframe/core';
import { useState, type ChangeEvent } from 'react';

import {
  preparePopupBackgroundImage,
  removePopupBackgroundImage,
  writePopupBackgroundImage,
  type PopupBackgroundImage,
} from '../storage/background-image';
import type { SettingsPersistenceStatus } from '../popup/use-settings';
import { PersonalPeriodNamesEditor } from './PersonalPeriodNamesEditor';
import { Select } from '../components/Select';

export interface PersonalizationTabProps {
  settings: UserSettings;
  themes: readonly ExtensionTheme[];
  backgroundImage: PopupBackgroundImage | null;
  onChange: (settings: UserSettings) => void;
  onPersonalPeriodNamesSave: (names: PersonalPeriodNames) => void;
  onBackgroundImageChange: (image: PopupBackgroundImage | null) => void;
  persistenceStatus: SettingsPersistenceStatus;
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="settings-toggle-row">
      <span>{label}</span>
      <span className="settings-toggle">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span aria-hidden="true" />
      </span>
    </label>
  );
}

export function PersonalizationTab({
  settings,
  themes,
  backgroundImage,
  onChange,
  onPersonalPeriodNamesSave,
  onBackgroundImageChange,
  persistenceStatus,
}: PersonalizationTabProps) {
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const neoSelected = settings.visualStyle === 'neo';
  const persistenceMessage =
    persistenceStatus === 'saving'
      ? 'Saving…'
      : persistenceStatus === 'saved'
        ? 'Saved'
        : persistenceStatus === 'error'
          ? 'Couldn’t save changes'
          : 'Changes save automatically';

  const uploadBackground = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImageBusy(true);
    setImageError(null);
    try {
      const prepared = await preparePopupBackgroundImage(file);
      const saved = await writePopupBackgroundImage(prepared);
      onBackgroundImageChange(saved);
      onChange({
        ...settings,
        backgroundImageEnabled: true,
        backgroundColor: settings.backgroundColor ?? saved.fallbackColor,
      });
    } catch (error) {
      setImageError(error instanceof Error ? error.message : 'That image could not be saved.');
    } finally {
      setImageBusy(false);
    }
  };

  const removeBackground = async () => {
    setImageBusy(true);
    setImageError(null);
    try {
      await removePopupBackgroundImage();
      onBackgroundImageChange(null);
      onChange({ ...settings, backgroundImageEnabled: false });
    } catch {
      setImageError('The background could not be removed.');
    } finally {
      setImageBusy(false);
    }
  };

  return (
    <div className="personalization-tab">
      <header className="personalization-tab__header">
        <div>
          <h1>Personalization</h1>
          <p>Colors, class names, and popup behavior.</p>
        </div>
        <p
          className={`personalization-save-status personalization-save-status--${persistenceStatus}`}
          role="status"
          aria-live="polite"
        >
          {persistenceMessage}
        </p>
      </header>

      <section className="settings-section settings-section--first" data-tour="appearance">
        <h2>Appearance</h2>
        <ToggleRow
          label="Dyslexia-friendly font"
          checked={settings.dyslexicFont}
          onChange={(checked) => onChange({ ...settings, dyslexicFont: checked })}
        />
        <fieldset className="theme-style-selector">
          <legend>Theme style</legend>
          <label className="theme-style-option theme-style-option--neo">
            <input
              type="radio"
              name="visual-style"
              value="neo"
              aria-label="Neumorphism — Raised controls"
              checked={neoSelected}
              onChange={() =>
                onChange({
                  ...settings,
                  visualStyle: 'neo',
                })
              }
            />
            <span>
              <strong>Neumorphism</strong>
              <small>Raised controls</small>
            </span>
          </label>
          <label className="theme-style-option theme-style-option--cards">
            <input
              type="radio"
              name="visual-style"
              value="basic"
              aria-label="Cards — Frosted glass"
              checked={settings.visualStyle === 'basic'}
              onChange={() => onChange({ ...settings, visualStyle: 'basic' })}
            />
            <span>
              <strong>Cards</strong>
              <small>Frosted glass</small>
            </span>
          </label>
        </fieldset>
        <div className="settings-field">
          <span>Color scheme</span>
          <Select
            aria-label="Color scheme"
            value={neoSelected ? settings.theme : settings.theme === 'dark' ? 'dark' : 'light'}
            onChange={(theme) => onChange({ ...settings, theme })}
            options={
              neoSelected
                ? [
                    { value: 'system', label: 'System' },
                    { value: 'light', label: 'Light' },
                    { value: 'dark', label: 'Dark' },
                    ...FEATURED_COLOR_SCHEMES.map((theme) => ({
                      value: theme.id,
                      label: theme.name,
                    })),
                    ...themes
                      .filter(
                        (theme) =>
                          theme.isEnabled &&
                          theme.id !== 'liquid-glass' &&
                          !FEATURED_COLOR_SCHEMES.some((featured) => featured.id === theme.id),
                      )
                      .map((theme) => ({ value: theme.id, label: theme.name })),
                  ]
                : [
                    { value: 'light', label: 'Light' },
                    { value: 'dark', label: 'Dark' },
                  ]
            }
          />
        </div>
      </section>

      {neoSelected ? null : (
        <section
          className="settings-section settings-section--background"
          aria-busy={imageBusy}
          data-tour="background"
        >
          <h2>Background image</h2>
          <div className="settings-section__disclosure-content">
            <div className="background-image-control">
              <div
                className="background-image-preview"
                style={
                  backgroundImage
                    ? { backgroundImage: `url(${backgroundImage.previewDataUrl})` }
                    : undefined
                }
                aria-label={backgroundImage ? 'Selected background preview' : 'No background image'}
              />
              <div className="background-image-actions">
                <label className="secondary-button background-upload-button">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    disabled={imageBusy}
                    onChange={(event) => void uploadBackground(event)}
                  />
                  {imageBusy ? 'Working…' : backgroundImage ? 'Replace' : 'Upload image'}
                </label>
                {backgroundImage ? (
                  <button
                    className="text-button danger-text"
                    type="button"
                    disabled={imageBusy}
                    onClick={() => void removeBackground()}
                  >
                    Remove
                  </button>
                ) : null}
              </div>
            </div>
            {backgroundImage ? (
              <ToggleRow
                label="Use background image"
                checked={settings.backgroundImageEnabled}
                onChange={(checked) => onChange({ ...settings, backgroundImageEnabled: checked })}
              />
            ) : null}
            {imageError ? (
              <p className="field-error" role="alert">
                {imageError}
              </p>
            ) : null}
          </div>
        </section>
      )}

      <section className="settings-section" data-tour="my-classes">
        <h2>My classes</h2>
        <PersonalPeriodNamesEditor
          names={settings.personalPeriodNames}
          onSave={onPersonalPeriodNamesSave}
        />
      </section>

      <section className="settings-section" data-tour="time-display">
        <h2>Time display</h2>
        <div className="settings-field">
          <span>Clock</span>
          <Select
            aria-label="Clock"
            value={settings.timeFormat}
            onChange={(value) =>
              onChange({ ...settings, timeFormat: value === '24h' ? '24h' : '12h' })
            }
            options={[
              { value: '12h', label: '12-hour' },
              { value: '24h', label: '24-hour' },
            ]}
          />
        </div>
        <ToggleRow
          label="Show seconds"
          checked={settings.showSeconds}
          onChange={(checked) => onChange({ ...settings, showSeconds: checked })}
        />
      </section>

      <section className="settings-section" data-tour="popup-behavior">
        <h2>Popup</h2>
        <div className="settings-field">
          <span>Default tab</span>
          <Select
            aria-label="Default tab"
            value={settings.defaultTab}
            onChange={(value) => {
              if (
                value === 'time' ||
                value === 'schedule' ||
                value === 'widgets' ||
                value === 'personalization'
              ) {
                onChange({ ...settings, defaultTab: value });
              }
            }}
            options={[
              { value: 'time', label: 'Time' },
              { value: 'schedule', label: 'Schedule' },
              { value: 'widgets', label: 'Widgets' },
              { value: 'personalization', label: 'Personalization' },
            ]}
          />
        </div>
        <ToggleRow
          label="Focus mode"
          checked={settings.focusMode}
          onChange={(checked) => onChange({ ...settings, focusMode: checked })}
        />
        <ToggleRow
          label="Reduce motion"
          checked={settings.reducedMotion}
          onChange={(checked) => onChange({ ...settings, reducedMotion: checked })}
        />
        <ToggleRow
          label="Auto refresh"
          checked={settings.autoRefresh}
          onChange={(checked) => onChange({ ...settings, autoRefresh: checked })}
        />
      </section>
    </div>
  );
}
