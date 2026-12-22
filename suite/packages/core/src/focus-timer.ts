import { z } from 'zod';

import { CURRENT_SCHEMA_VERSION } from './constants';

export const FocusTimerConfigSchema = z
  .object({
    focusDurationSeconds: z
      .number()
      .int()
      .min(60)
      .max(24 * 60 * 60),
    breakDurationSeconds: z
      .number()
      .int()
      .min(60)
      .max(24 * 60 * 60),
  })
  .strict();
export type FocusTimerConfig = z.infer<typeof FocusTimerConfigSchema>;

export const DEFAULT_FOCUS_TIMER_CONFIG: FocusTimerConfig = {
  focusDurationSeconds: 25 * 60,
  breakDurationSeconds: 5 * 60,
};

export const FocusTimerStateSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    config: FocusTimerConfigSchema,
    phase: z.enum(['focus', 'break']),
    status: z.enum(['idle', 'running', 'paused']),
    startedAtMs: z.number().int().nonnegative().nullable(),
    endsAtMs: z.number().int().nonnegative().nullable(),
    remainingSeconds: z.number().int().nonnegative(),
    completedSessions: z.number().int().nonnegative(),
    updatedAtMs: z.number().int().nonnegative(),
  })
  .strict();
export type FocusTimerState = z.infer<typeof FocusTimerStateSchema>;
export type FocusTimerPhase = FocusTimerState['phase'];
export type FocusTimerStatus = FocusTimerState['status'];

export type FocusTimerEvent =
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'reset' }
  | { type: 'tick' }
  | { type: 'skip' }
  | { type: 'configure'; config: FocusTimerConfig };

const durationForPhase = (config: FocusTimerConfig, phase: FocusTimerPhase): number =>
  phase === 'focus' ? config.focusDurationSeconds : config.breakDurationSeconds;

const secondsUntil = (endsAtMs: number, nowMs: number): number =>
  Math.max(0, Math.ceil((endsAtMs - nowMs) / 1000));

export function createFocusTimer(
  config: FocusTimerConfig = DEFAULT_FOCUS_TIMER_CONFIG,
  nowMs = Date.now(),
): FocusTimerState {
  const validConfig = FocusTimerConfigSchema.parse(config);
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    config: validConfig,
    phase: 'focus',
    status: 'idle',
    startedAtMs: null,
    endsAtMs: null,
    remainingSeconds: validConfig.focusDurationSeconds,
    completedSessions: 0,
    updatedAtMs: nowMs,
  };
}

const restoreRunningTimer = (state: FocusTimerState, nowMs: number): FocusTimerState => {
  if (state.status !== 'running' || state.endsAtMs === null) return state;
  if (nowMs < state.endsAtMs) {
    return { ...state, remainingSeconds: secondsUntil(state.endsAtMs, nowMs), updatedAtMs: nowMs };
  }

  const focusMs = state.config.focusDurationSeconds * 1000;
  const breakMs = state.config.breakDurationSeconds * 1000;
  const cycleMs = focusMs + breakMs;
  let focusEndMs: number;
  const completedBeforeFocusEnd = state.completedSessions;

  if (state.phase === 'focus') {
    focusEndMs = state.endsAtMs;
  } else {
    focusEndMs = state.endsAtMs + focusMs;
    if (nowMs < focusEndMs) {
      return {
        ...state,
        phase: 'focus',
        startedAtMs: state.endsAtMs,
        endsAtMs: focusEndMs,
        remainingSeconds: secondsUntil(focusEndMs, nowMs),
        updatedAtMs: nowMs,
      };
    }
  }

  const elapsedFromFocusEnd = nowMs - focusEndMs;
  const completedCycles = Math.floor(elapsedFromFocusEnd / cycleMs);
  const remainderMs = elapsedFromFocusEnd % cycleMs;
  const completedSessions = completedBeforeFocusEnd + completedCycles + 1;
  const cycleStartMs = focusEndMs + completedCycles * cycleMs;

  if (remainderMs < breakMs) {
    const endMs = cycleStartMs + breakMs;
    return {
      ...state,
      phase: 'break',
      startedAtMs: cycleStartMs,
      endsAtMs: endMs,
      remainingSeconds: secondsUntil(endMs, nowMs),
      completedSessions,
      updatedAtMs: nowMs,
    };
  }

  const startMs = cycleStartMs + breakMs;
  const endMs = cycleStartMs + cycleMs;
  return {
    ...state,
    phase: 'focus',
    startedAtMs: startMs,
    endsAtMs: endMs,
    remainingSeconds: secondsUntil(endMs, nowMs),
    completedSessions,
    updatedAtMs: nowMs,
  };
};

export function restoreFocusTimer(input: unknown, nowMs = Date.now()): FocusTimerState {
  const parsed = FocusTimerStateSchema.safeParse(input);
  if (!parsed.success) return createFocusTimer(DEFAULT_FOCUS_TIMER_CONFIG, nowMs);
  return restoreRunningTimer(parsed.data, nowMs);
}

export function transitionFocusTimer(
  input: FocusTimerState,
  event: FocusTimerEvent,
  nowMs = Date.now(),
): FocusTimerState {
  const state = restoreFocusTimer(input, nowMs);
  switch (event.type) {
    case 'start':
      if (state.status !== 'idle') return state;
      return {
        ...state,
        status: 'running',
        startedAtMs: nowMs,
        endsAtMs: nowMs + state.remainingSeconds * 1000,
        updatedAtMs: nowMs,
      };
    case 'pause':
      if (state.status !== 'running' || state.endsAtMs === null) return state;
      return {
        ...state,
        status: 'paused',
        startedAtMs: null,
        endsAtMs: null,
        remainingSeconds: secondsUntil(state.endsAtMs, nowMs),
        updatedAtMs: nowMs,
      };
    case 'resume':
      if (state.status !== 'paused') return state;
      return {
        ...state,
        status: 'running',
        startedAtMs: nowMs,
        endsAtMs: nowMs + state.remainingSeconds * 1000,
        updatedAtMs: nowMs,
      };
    case 'reset':
      return createFocusTimer(state.config, nowMs);
    case 'tick':
      return state;
    case 'skip': {
      const nextPhase: FocusTimerPhase = state.phase === 'focus' ? 'break' : 'focus';
      const duration = durationForPhase(state.config, nextPhase);
      if (state.status === 'running') {
        return {
          ...state,
          phase: nextPhase,
          startedAtMs: nowMs,
          endsAtMs: nowMs + duration * 1000,
          remainingSeconds: duration,
          updatedAtMs: nowMs,
        };
      }
      return {
        ...state,
        phase: nextPhase,
        startedAtMs: null,
        endsAtMs: null,
        remainingSeconds: duration,
        updatedAtMs: nowMs,
      };
    }
    case 'configure': {
      const config = FocusTimerConfigSchema.parse(event.config);
      return {
        ...createFocusTimer(config, nowMs),
        completedSessions: state.completedSessions,
      };
    }
  }
}

export function getFocusTimerRemaining(input: FocusTimerState, nowMs = Date.now()): number {
  return restoreFocusTimer(input, nowMs).remainingSeconds;
}

export function getNextTimerAlarmAt(state: FocusTimerState): number | null {
  return state.status === 'running' ? state.endsAtMs : null;
}
