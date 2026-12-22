import {
  createFocusTimer,
  restoreFocusTimer,
  type FocusTimerEvent,
  type FocusTimerState,
} from '@bellframe/core';
import { LoaderCircle, Pause, Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  readFocusTimer,
  restoreAndPersistFocusTimer,
  updateFocusTimer,
} from '../storage/focus-timer';

function formatTimer(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

export function FocusTimer() {
  const [storedTimer, setStoredTimer] = useState<FocusTimerState>(() => createFocusTimer());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [focusMinutes, setFocusMinutes] = useState('25');
  const [breakMinutes, setBreakMinutes] = useState('5');
  const [pendingAction, setPendingAction] = useState<FocusTimerEvent['type'] | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    void readFocusTimer().then((timer) => {
      setStoredTimer(timer);
      setFocusMinutes(String(timer.config.focusDurationSeconds / 60));
      setBreakMinutes(String(timer.config.breakDurationSeconds / 60));
    });
  }, []);

  useEffect(() => {
    if (storedTimer.status !== 'running') return undefined;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [storedTimer.status]);

  const timer = useMemo(() => restoreFocusTimer(storedTimer, nowMs), [nowMs, storedTimer]);

  useEffect(() => {
    const phaseChanged =
      timer.phase !== storedTimer.phase ||
      timer.completedSessions !== storedTimer.completedSessions ||
      timer.endsAtMs !== storedTimer.endsAtMs;
    if (!phaseChanged) return;
    void restoreAndPersistFocusTimer(nowMs).then(setStoredTimer);
  }, [nowMs, storedTimer, timer]);

  const transition = useCallback(async (event: FocusTimerEvent) => {
    setPendingAction(event.type);
    setActionError(null);
    try {
      const next = await updateFocusTimer(event);
      setStoredTimer(next);
      setNowMs(Date.now());
    } catch {
      setActionError('The timer could not be saved. Try again.');
    } finally {
      setPendingAction(null);
    }
  }, []);

  const configure = async () => {
    const focus = Math.round(Number(focusMinutes));
    const rest = Math.round(Number(breakMinutes));
    if (!Number.isFinite(focus) || !Number.isFinite(rest)) return;
    await transition({
      type: 'configure',
      config: {
        focusDurationSeconds: Math.min(1440, Math.max(1, focus)) * 60,
        breakDurationSeconds: Math.min(1440, Math.max(1, rest)) * 60,
      },
    });
  };

  return (
    <section
      className="tool-panel focus-tool"
      aria-labelledby="focus-heading"
      aria-busy={pendingAction !== null}
    >
      <h2 id="focus-heading">Focus timer</h2>
      <p className="focus-phase">{timer.phase === 'focus' ? 'Focus' : 'Break'}</p>
      <time className="focus-countdown" dateTime={`PT${timer.remainingSeconds}S`}>
        {formatTimer(timer.remainingSeconds)}
      </time>
      <p className="focus-sessions">
        {timer.completedSessions} focus {timer.completedSessions === 1 ? 'session' : 'sessions'}{' '}
        completed
      </p>
      <div className="focus-controls">
        {timer.status === 'running' ? (
          <button
            className="primary-button primary-button--compact"
            type="button"
            disabled={pendingAction !== null}
            onClick={() => void transition({ type: 'pause' })}
          >
            {pendingAction === 'pause' ? (
              <LoaderCircle className="is-spinning" aria-hidden="true" />
            ) : (
              <Pause aria-hidden="true" />
            )}{' '}
            {pendingAction === 'pause' ? 'Pausing…' : 'Pause'}
          </button>
        ) : (
          <button
            className="primary-button primary-button--compact"
            type="button"
            disabled={pendingAction !== null}
            onClick={() =>
              void transition({ type: timer.status === 'paused' ? 'resume' : 'start' })
            }
          >
            {pendingAction === 'start' || pendingAction === 'resume' ? (
              <LoaderCircle className="is-spinning" aria-hidden="true" />
            ) : (
              <Play aria-hidden="true" />
            )}{' '}
            {pendingAction === 'start'
              ? 'Starting…'
              : pendingAction === 'resume'
                ? 'Resuming…'
                : timer.status === 'paused'
                  ? 'Resume'
                  : 'Start'}
          </button>
        )}
        <button
          className="secondary-button"
          type="button"
          disabled={pendingAction !== null}
          onClick={() => void transition({ type: 'reset' })}
        >
          {pendingAction === 'reset' ? (
            <LoaderCircle className="is-spinning" aria-hidden="true" />
          ) : (
            <RotateCcw aria-hidden="true" />
          )}{' '}
          {pendingAction === 'reset' ? 'Resetting…' : 'Reset'}
        </button>
      </div>
      {actionError ? (
        <p className="field-error" role="alert">
          {actionError}
        </p>
      ) : null}
      <fieldset
        className="timer-config"
        disabled={timer.status === 'running' || pendingAction !== null}
      >
        <legend>Durations</legend>
        <label>
          <span>Focus</span>
          <span>
            <input
              type="number"
              min="1"
              max="1440"
              value={focusMinutes}
              onChange={(event) => setFocusMinutes(event.target.value)}
            />{' '}
            min
          </span>
        </label>
        <label>
          <span>Break</span>
          <span>
            <input
              type="number"
              min="1"
              max="1440"
              value={breakMinutes}
              onChange={(event) => setBreakMinutes(event.target.value)}
            />{' '}
            min
          </span>
        </label>
        <button className="text-button" type="button" onClick={() => void configure()}>
          {pendingAction === 'configure' ? 'Applying…' : 'Apply durations'}
        </button>
      </fieldset>
    </section>
  );
}
