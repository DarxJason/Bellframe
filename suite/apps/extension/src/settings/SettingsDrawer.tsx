import { RefreshCw, X } from 'lucide-react';
import { useRef, useState } from 'react';

import { isNameAllowed, NAME_REJECTED_MESSAGE } from '../onboarding/name-filter';
import { cleanDisplayName } from '../onboarding/onboarding-state';

import { useModalFocus } from '../a11y/useModalFocus';
import type { ScheduleSnapshot } from '../api/schedule-sync';
import type { PopupBackgroundImage } from '../storage/background-image';

export interface SettingsDrawerProps {
  open: boolean;
  schedule: ScheduleSnapshot;
  refreshing: boolean;
  refreshError?: string | null;
  onBackgroundImageChange: (image: PopupBackgroundImage | null) => void;
  onRefresh: () => void;
  onReset: () => Promise<void>;
  onClose: () => void;
  accountEmail?: string;
  onSignOut?: () => void;
  /** Replays the tour from the start; omitted where the tour cannot run. */
  onRestartTour?: (() => void) | undefined;
  /** Current greeting name and the saver for it. */
  name?: string;
  onNameChange?: (name: string) => void;
  /** The onboarding tour drives the drawer, so it must not trap focus or inert the page. */
  tourActive?: boolean;
}

function formatTimestamp(value: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(value);
}

export function SettingsDrawer({
  open,
  schedule,
  refreshing,
  refreshError,
  onBackgroundImageChange,
  onRefresh,
  onReset,
  onClose,
  accountEmail,
  onSignOut,
  onRestartTour,
  name,
  onNameChange,
  tourActive = false,
}: SettingsDrawerProps) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const saveName = () => {
    const clean = cleanDisplayName(nameDraft ?? name ?? '');
    if (!clean) return setNameError('Enter a name.');
    if (!isNameAllowed(clean)) return setNameError(NAME_REJECTED_MESSAGE);
    onNameChange?.(clean);
    setNameDraft(null);
    setNameError(null);
  };

  useModalFocus(drawer, {
    active: open && !tourActive,
    onEscape: onClose,
    initialFocus: () => closeButton.current,
    restoreFocus: () => document.querySelector<HTMLButtonElement>('[aria-label="Open settings"]'),
  });

  const resetSettings = async () => {
    setResetting(true);
    setResetError(null);
    try {
      await onReset();
      onBackgroundImageChange(null);
    } catch {
      setResetError('Settings could not be reset. Try again.');
    } finally {
      setResetting(false);
    }
  };

  const closing = !open;

  return (
    <div
      className={`settings-overlay ${closing ? 'is-closing' : 'is-open'}`}
      role="presentation"
      aria-hidden={closing || undefined}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={drawer}
        className="settings-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-heading"
      >
        <header className="settings-header">
          <h1 id="settings-heading">Settings</h1>
          <button
            ref={closeButton}
            className="drawer-close"
            type="button"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="settings-content">
          <section
            className="settings-section settings-section--first"
            data-tour="settings-schedule"
          >
            <h2>Schedule</h2>
            <dl className="status-list">
              <div>
                <dt>Source</dt>
                <dd>
                  {schedule.source === 'live'
                    ? 'Live'
                    : schedule.source === 'offline'
                      ? 'Offline cache'
                      : 'Cached'}
                </dd>
              </div>
              <div>
                <dt>Last sync</dt>
                <dd>{formatTimestamp(schedule.fetchedAt)}</dd>
              </div>
              <div>
                <dt>Version</dt>
                <dd title={schedule.data.version}>{schedule.data.version}</dd>
              </div>
            </dl>
            {schedule.stale ? <p className="settings-warning">Saved schedule is stale.</p> : null}
            {refreshError ? (
              <p className="field-error" role="alert">
                {refreshError}
              </p>
            ) : null}
            <button
              className="secondary-button full-width-button"
              type="button"
              onClick={onRefresh}
              disabled={refreshing || resetting}
            >
              <RefreshCw aria-hidden="true" className={refreshing ? 'is-spinning' : ''} />
              {refreshing ? 'Refreshing…' : 'Refresh schedule'}
            </button>
          </section>
          {onNameChange ? (
            <section className="settings-section" data-tour="settings-name">
              <h2>Your name</h2>
              <form
                className="settings-field"
                onSubmit={(event) => {
                  event.preventDefault();
                  saveName();
                }}
              >
                <input
                  type="text"
                  aria-label="Your name"
                  value={nameDraft ?? name ?? ''}
                  maxLength={40}
                  autoComplete="given-name"
                  placeholder="Enter your name"
                  onChange={(event) => {
                    setNameDraft(event.target.value);
                    setNameError(null);
                  }}
                />
                {nameError ? (
                  <p className="field-error" role="alert">
                    {nameError}
                  </p>
                ) : null}
                <button
                  className="secondary-button full-width-button"
                  type="submit"
                  disabled={nameDraft === null || nameDraft === name}
                >
                  Save name
                </button>
              </form>
            </section>
          ) : null}
          {onRestartTour ? (
            <section className="settings-section" data-tour="settings-tutorial">
              <h2>Tutorial</h2>
              <p>Walk through Bellframe’s features again.</p>
              <button
                className="secondary-button full-width-button"
                type="button"
                onClick={onRestartTour}
                disabled={resetting}
              >
                Restart tutorial
              </button>
            </section>
          ) : null}
          {accountEmail && onSignOut ? (
            <section className="settings-section" data-tour="settings-account">
              <h2>Account</h2>
              <p>{accountEmail}</p>
              <p>Your settings and class names stay on this device when you sign out.</p>
              <button className="text-button danger-text" type="button" onClick={onSignOut}>
                Sign out
              </button>
            </section>
          ) : null}
          <section className="settings-section settings-section--reset" data-tour="settings-reset">
            {resetError ? (
              <p className="field-error" role="alert">
                {resetError}
              </p>
            ) : null}
            <button
              className="text-button danger-text"
              type="button"
              disabled={resetting || refreshing}
              aria-busy={resetting}
              onClick={() => void resetSettings()}
            >
              {resetting ? 'Resetting…' : 'Reset settings'}
            </button>
          </section>
        </div>
      </aside>
    </div>
  );
}
