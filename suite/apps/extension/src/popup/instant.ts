import { AUTH_MOCK_ENABLED, SCHOOL_DOMAIN, SCHOOL_TIMEZONE } from '../config';
import type { ExtensionSession } from '../auth/types';
import { STORAGE_KEYS } from '../storage/keys';
import {
  displayLabels,
  evaluatePopupStartup,
  formatPopupClock,
  formatPopupCountdown,
  formatPopupDate,
  readTrustedPopupStartup,
  resolvePopupStartupTheme,
  type PopupStartupBlock,
  type PopupStartupRecord,
  type PopupStartupResult,
} from './instant-model';

declare global {
  interface Window {
    __BELLFRAME_STOP_INSTANT__?: () => void;
  }
}

const root = document.getElementById('root');
const instantRoot = document.getElementById('bellframe-instant-root');
const instantIds = {
  heading: 'bellframe-instant-heading',
  primary: 'bellframe-instant-primary',
  secondary: 'bellframe-instant-secondary',
  timer: 'bellframe-instant-timer',
  suffix: 'bellframe-instant-suffix',
  range: 'bellframe-instant-range',
  progress: 'bellframe-instant-progress',
  progressBar: 'bellframe-instant-progress-bar',
  status: 'bellframe-instant-status',
  date: 'bellframe-instant-date',
};

function mark(name: string) {
  if (typeof performance?.mark === 'function') performance.mark(name);
}

function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'function') {
      resolve();
      return;
    }
    requestAnimationFrame(() => resolve());
  });
}

function text(id: string, value: string | null | undefined) {
  const node = document.getElementById(id);
  if (!node) return;
  if (value) {
    node.textContent = value;
    node.removeAttribute('hidden');
  } else {
    node.textContent = '';
    node.setAttribute('hidden', '');
  }
}

function todayInTimeZone(now: Date): string | null {
  try {
    const values: Record<string, string> = {};
    const formatter = new Intl.DateTimeFormat('en-CA-u-ca-iso8601', {
      timeZone: SCHOOL_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    for (const part of formatter.formatToParts(now)) {
      if (part.type !== 'literal') values[part.type] = part.value;
    }
    return values.year && values.month && values.day
      ? `${values.year}-${values.month}-${values.day}`
      : null;
  } catch {
    return null;
  }
}

function panelCopy(result: PopupStartupResult, record: PopupStartupRecord) {
  if (result.currentBlock?.type === 'passing') {
    const next = result.nextBlock ? displayLabels(result.nextBlock, record.settings) : null;
    return {
      heading: next ? `Next: ${next.primary}` : 'No more classes today',
      primary: 'Passing time',
      secondary: next?.secondary ?? null,
      suffix: next ? 'until the next class' : 'remaining',
    };
  }

  if (result.currentBlock) {
    const labels = displayLabels(result.currentBlock, record.settings);
    return {
      heading:
        result.currentBlock.type === 'class'
          ? 'Current class'
          : `Current ${result.currentBlock.type}`,
      primary: labels.primary,
      secondary: labels.secondary,
      suffix: 'remaining',
    };
  }

  if (result.state === 'before-school') {
    const next = result.nextBlock ? displayLabels(result.nextBlock, record.settings) : null;
    return {
      heading: 'School begins in',
      primary: next?.primary ?? 'School begins soon',
      secondary: next?.secondary ?? null,
      suffix: 'until the first bell',
    };
  }

  if (result.state === 'passing' || result.state === 'between-blocks') {
    const next = result.nextBlock ? displayLabels(result.nextBlock, record.settings) : null;
    return {
      heading: next ? `Next: ${next.primary}` : 'Passing time',
      primary: 'Passing time',
      secondary: next?.secondary ?? null,
      suffix: next ? 'until the next class' : 'remaining',
    };
  }

  return {
    heading: 'Schedule status',
    primary: result.statusText,
    secondary: null,
    suffix: '',
  };
}

function formatRange(block: PopupStartupBlock | null, record: PopupStartupRecord) {
  if (!block) return null;
  return `${formatPopupClock(block.startTime, record.settings.timeFormat)} - ${formatPopupClock(
    block.endTime,
    record.settings.timeFormat,
  )}`;
}

function applyTheme(record: PopupStartupRecord) {
  if (!instantRoot) return;
  instantRoot.setAttribute('data-theme', resolvePopupStartupTheme(record.settings));
  instantRoot.setAttribute('data-visual-style', record.settings.visualStyle);
  instantRoot.setAttribute('data-reduced-motion', record.settings.reducedMotion ? 'true' : 'false');
  const tokens = record.themeTokens;
  if (!tokens) return;
  const style = instantRoot.style;
  style.setProperty('--bellframe-bg', tokens.background);
  style.setProperty('--bellframe-surface', tokens.surface);
  style.setProperty('--bellframe-surface-strong', tokens.surfaceStrong);
  style.setProperty('--bellframe-surface-subtle', tokens.surface);
  style.setProperty('--bellframe-text', tokens.primaryText);
  style.setProperty('--bellframe-text-muted', tokens.secondaryText);
  style.setProperty('--bellframe-border', tokens.border);
  style.setProperty('--bellframe-accent', tokens.accent);
  style.setProperty('--bellframe-accent-strong', tokens.accentStrong);
  style.setProperty('--bellframe-backdrop', tokens.backdrop);
  style.setProperty('--bellframe-success', tokens.success);
  style.setProperty('--bellframe-warning', tokens.warning);
  style.setProperty('--bellframe-danger', tokens.error);
  const appearance = record.appearance;
  if (record.settings.visualStyle === 'basic' && appearance?.backgroundImagePreview) {
    style.setProperty('--bellframe-background-image', `url(${appearance.backgroundImagePreview})`);
    instantRoot.setAttribute('data-background-image', 'true');
  } else {
    style.removeProperty('--bellframe-background-image');
    instantRoot.removeAttribute('data-background-image');
  }
}

function renderInstant(record: PopupStartupRecord, now = new Date()) {
  if (!instantRoot) return;
  applyTheme(record);
  const result = evaluatePopupStartup(record, now, SCHOOL_TIMEZONE);
  const countdown = formatPopupCountdown(result.secondsRemaining, record.settings.showSeconds);

  if (record.settings.focusMode) {
    instantRoot.setAttribute('data-focus-mode', 'true');
    text(instantIds.heading, null);
    text(instantIds.primary, null);
    text(instantIds.secondary, null);
    text(instantIds.timer, countdown ?? '--:--');
    text(instantIds.suffix, null);
    text(instantIds.range, null);
    text(instantIds.status, null);
    text(instantIds.date, null);
    document.getElementById(instantIds.progress)?.setAttribute('hidden', '');
    instantRoot.setAttribute('data-instant-ready', 'true');
    return;
  }

  instantRoot.removeAttribute('data-focus-mode');
  const copy = panelCopy(result, record);
  const rangeBlock =
    result.currentBlock ?? (result.state === 'before-school' ? result.nextBlock : null);
  const progress = Math.round(Math.min(1, Math.max(0, result.progress)) * 100);
  const hasProgress = result.currentBlock !== null && countdown !== null;
  const today = todayInTimeZone(now);

  text(instantIds.heading, copy.heading);
  text(instantIds.primary, copy.primary);
  text(instantIds.secondary, copy.secondary);
  text(instantIds.timer, countdown);
  text(instantIds.suffix, countdown ? copy.suffix : null);
  text(instantIds.range, formatRange(rangeBlock, record));
  text(instantIds.status, result.statusText);
  text(instantIds.date, today ? formatPopupDate(today) : null);

  const progressNode = document.getElementById(instantIds.progress);
  const progressBar = document.getElementById(instantIds.progressBar);
  if (progressNode && progressBar) {
    if (hasProgress) {
      progressNode.removeAttribute('hidden');
      progressNode.setAttribute('aria-label', `Progress through ${copy.primary}`);
      progressNode.setAttribute('aria-valuenow', String(progress));
      progressBar.style.width = `${progress}%`;
    } else {
      progressNode.setAttribute('hidden', '');
      progressBar.style.width = '0%';
    }
  }

  instantRoot.setAttribute('data-instant-ready', 'true');
}

async function loadTrustedStartup() {
  const local = globalThis.chrome?.storage?.local;
  const sessionArea = globalThis.chrome?.storage?.session;
  if (!local || !sessionArea) return null;
  // Only the private, in-browser session can reveal the cached UI. A durable
  // email, refresh token, or old public snapshot is never a sign-in assertion.
  const values = await sessionArea.get(STORAGE_KEYS.authSession);
  const session = values[STORAGE_KEYS.authSession] as Partial<ExtensionSession> | undefined;
  if (
    !session ||
    session.isPublic ||
    (session.isMock && !AUTH_MOCK_ENABLED) ||
    session.user?.emailVerified !== true ||
    typeof session.user?.email !== 'string' ||
    session.user.email.trim().toLowerCase().split('@').length !== 2 ||
    session.user.email.trim().toLowerCase().split('@')[1] !== SCHOOL_DOMAIN ||
    !((session.expiresAt ?? 0) > Date.now() + 60_000)
  )
    return null;
  return readTrustedPopupStartup(
    {
      get: (keys) => local.get([...keys]),
    },
    STORAGE_KEYS.popupStartup,
    {
      timezone: SCHOOL_TIMEZONE,
    },
  );
}

async function start() {
  mark('bellframe:script-start');
  const mainPromise = import('./main');

  let timerId: number | null = null;
  let protectedStateInvalidated = false;
  const storageChanges = globalThis.chrome?.storage?.onChanged;
  const handleStorageChange = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: chrome.storage.AreaName,
  ) => {
    const sessionRemoved = areaName === 'session' && STORAGE_KEYS.authSession in changes;
    if (areaName !== 'local' && !sessionRemoved) return;
    const startupRemoved =
      STORAGE_KEYS.popupStartup in changes &&
      changes[STORAGE_KEYS.popupStartup]?.newValue === undefined;
    if (!startupRemoved && !sessionRemoved) return;
    protectedStateInvalidated = true;
    if (timerId !== null) window.clearTimeout(timerId);
    timerId = null;
    instantRoot?.removeAttribute('data-instant-ready');
  };
  storageChanges?.addListener(handleStorageChange);
  window.__BELLFRAME_STOP_INSTANT__ = () => {
    if (timerId !== null) window.clearTimeout(timerId);
    timerId = null;
    storageChanges?.removeListener(handleStorageChange);
  };
  try {
    // This only renders a validated public snapshot already stored by the extension.
    const record = await loadTrustedStartup();
    if (!protectedStateInvalidated && record?.settings.defaultTab === 'time') {
      renderInstant(record);
      const resolutionMs = record.settings.showSeconds ? 1000 : 60_000;
      const tick = () => {
        if (protectedStateInvalidated) return;
        renderInstant(record);
        const delay = resolutionMs - (Date.now() % resolutionMs) + 16;
        timerId = window.setTimeout(tick, delay);
      };
      timerId = window.setTimeout(tick, resolutionMs - (Date.now() % resolutionMs) + 16);
      void afterPaint().then(() => mark('bellframe:timer-visible'));
    }
  } catch {
    // React continues loading even when local storage is unavailable.
  }

  await mainPromise;
}

if (!root) {
  throw new Error('Bellframe popup root is missing.');
}

void start();
