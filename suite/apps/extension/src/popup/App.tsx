import {
  blocksForDivision,
  evaluateSchedule,
  getDateInTimeZone,
  getPersonalizedScheduleStatusText,
  resolveVisualStyleTheme,
  SCHOOL_BELL_DELAY_MS,
  zonedDateTimeToEpochMs,
  type PersonalPeriodNames,
  type ScheduleCache,
  type ScheduleDay,
  type UserSettings,
} from '@bellframe/core';
import {
  BottomTabs,
  BellframeHeader,
  BellframeMark,
  TimeView,
  type ScheduleCacheState,
  type BellframeTab,
} from '@bellframe/ui';
import { Copy, Focus, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { SCHOOL_NAME, SCHOOL_TIMEZONE } from '../config';
import type { ExtensionSession } from '../auth/types';
import type { LocalPopupBootstrap } from './bootstrap';
import { markPopupPerformance, markPopupPerformanceAfterPaint } from './performance';
import { findDay, useSchedule } from './use-schedule';
import { useAuth } from './use-auth';
import { AuthGate } from './AuthGate';
import { useSettings, type SettingsPersistenceStatus } from './use-settings';
import { formatPopupCountdown } from './instant-model';
import { createPopupAppearance, popupAppearanceStyle, type PopupAppearance } from './appearance';
import type { PopupBackgroundImage } from '../storage/background-image';
import { switchLaunchSurface, type LaunchSurface } from '../launch-surface';
import { useClock } from './use-clock';
import {
  claimVersionSplash,
  completeOnboarding,
  FALLBACK_NAME,
  readDisplayName,
  readOnboarding,
  saveDisplayName,
  saveTourProgress,
  type TourName,
} from '../onboarding/onboarding-state';
import {
  SIDE_PANEL_REFRESH,
  SIDE_PANEL_TOUR,
  WIDGET_REFRESH,
  WIDGET_TOUR,
  type TourStep,
} from '../onboarding/tour-steps';
import { isNameAllowed } from '../onboarding/name-filter';
import { greetingFor, salutationFor, schoolHour } from './greeting';
import { CardsGreeting, CardsNextBell, CardsPopupHome } from './CardsHome';

const TAB_ORDER: readonly BellframeTab[] = ['time', 'schedule', 'widgets', 'personalization'];
type TabMotionDirection = 'forward' | 'backward';
type ScheduleMotionDirection = 'previous' | 'next';

const loadSettingsDrawer = () =>
  Promise.all([import('../settings/SettingsDrawer'), import('virtual:bellframe-settings.css')]).then(
    ([module]) => ({ default: module.SettingsDrawer }),
  );
const loadScheduleDayList = () =>
  Promise.all([import('@bellframe/ui/schedule-day-list'), import('virtual:bellframe-schedule.css')]).then(
    ([module]) => ({ default: module.ScheduleDayList }),
  );
const loadPersonalizationTab = () =>
  Promise.all([
    import('../settings/PersonalizationTab'),
    import('virtual:bellframe-personalization.css'),
    import('virtual:bellframe-settings.css'),
  ]).then(([module]) => ({ default: module.PersonalizationTab }));
const loadWidgetsTab = () =>
  Promise.all([import('../widgets/WidgetsTab'), import('virtual:bellframe-widgets.css')]).then(
    ([module]) => ({ default: module.WidgetsTab }),
  );
const loadTimeWidgets = () =>
  Promise.all([import('../widgets/TimeWidgets'), import('virtual:bellframe-widgets.css')]).then(
    ([module]) => ({ default: module.TimeWidgets }),
  );

const loadTour = () =>
  Promise.all([import('../onboarding/Tour'), import('virtual:bellframe-settings.css')]).then(
    ([module]) => ({ default: module.Tour }),
  );

const loadVersionSplash = () =>
  Promise.all([import('./VersionSplash'), import('virtual:bellframe-settings.css')]).then(
    ([module]) => ({ default: module.VersionSplash }),
  );

const LazySettingsDrawer = lazy(loadSettingsDrawer);
const LazyVersionSplash = lazy(loadVersionSplash);
const LazyTour = lazy(loadTour);
const LazyScheduleDayList = lazy(loadScheduleDayList);
const LazyPersonalizationTab = lazy(loadPersonalizationTab);
const LazyWidgetsTab = lazy(loadWidgetsTab);
const LazyTimeWidgets = lazy(loadTimeWidgets);

function preloadTab(tab: BellframeTab): Promise<unknown> {
  if (tab === 'schedule') return loadScheduleDayList();
  if (tab === 'widgets') return loadWidgetsTab();
  if (tab === 'personalization') return loadPersonalizationTab();
  return Promise.resolve();
}

function isFullscreenMode(): boolean {
  try {
    return new URL(globalThis.location.href).searchParams.get('fullscreen') === '1';
  } catch {
    return false;
  }
}

function isSidePanelMode(): boolean {
  try {
    const url = new URL(globalThis.location.href);
    return url.pathname.endsWith('/sidepanel.html') || url.searchParams.get('sidepanel') === '1';
  } catch {
    return false;
  }
}

function fullscreenReturnSurface(): LaunchSurface {
  try {
    return new URL(globalThis.location.href).searchParams.get('return') === 'popup'
      ? 'popup'
      : 'side-panel';
  } catch {
    return 'side-panel';
  }
}

async function currentWindowId(): Promise<number | null> {
  const windowsApi = globalThis.chrome?.windows;
  if (!windowsApi?.getCurrent) return null;
  const currentWindow = await windowsApi.getCurrent();
  return typeof currentWindow.id === 'number' ? currentWindow.id : null;
}

async function closeLaunchSurface(surface: LaunchSurface, windowId: number | null): Promise<void> {
  if (surface === 'side-panel' && windowId !== null && globalThis.chrome?.sidePanel?.close) {
    await globalThis.chrome.sidePanel.close({ windowId });
    return;
  }
  globalThis.close?.();
}

function fullscreenUrl(returnSurface: LaunchSurface): string {
  const path = `popup.html?fullscreen=1&return=${returnSurface}`;
  if (globalThis.chrome?.runtime?.getURL) return globalThis.chrome.runtime.getURL(path);
  return new URL(path, globalThis.location.href).href;
}

async function openOrFocusFullscreenPage(returnSurface: LaunchSurface): Promise<void> {
  const url = fullscreenUrl(returnSurface);
  const fullscreenUrls = [fullscreenUrl('side-panel'), fullscreenUrl('popup')];
  const sourceWindowIdPromise = currentWindowId();
  const tabs = globalThis.chrome?.tabs;
  if (tabs?.query) {
    const existing = (await tabs.query({ url: fullscreenUrls })).find(
      (tab) => typeof tab.id === 'number',
    );
    if (existing?.id !== undefined) {
      await tabs.update(existing.id, {
        active: true,
        ...(existing.url === url ? {} : { url }),
      });
      if (typeof existing.windowId === 'number' && globalThis.chrome?.windows?.update) {
        await globalThis.chrome.windows.update(existing.windowId, { focused: true });
      }
    } else {
      await tabs.create({ url });
    }
    await closeLaunchSurface(returnSurface, await sourceWindowIdPromise);
    return;
  }
  if (tabs?.create) {
    await tabs.create({ url });
    await closeLaunchSurface(returnSurface, await sourceWindowIdPromise);
    return;
  }
  globalThis.open(url, '_blank', 'noopener,noreferrer');
  await closeLaunchSurface(returnSurface, await sourceWindowIdPromise);
}

async function closeFullscreenPage(returnSurface: LaunchSurface): Promise<void> {
  const chromeApi = globalThis.chrome;
  const tabs = globalThis.chrome?.tabs;
  const current = tabs?.getCurrent ? await tabs.getCurrent() : null;
  const windowId =
    typeof current?.windowId === 'number' ? current.windowId : await currentWindowId();

  if (chromeApi && windowId !== null) {
    if (returnSurface === 'side-panel' && chromeApi.sidePanel?.open) {
      await chromeApi.sidePanel.open({ windowId });
    } else if (returnSurface === 'popup') {
      const actionApi = chromeApi.action as {
        openPopup?: (options?: { windowId?: number }) => Promise<void>;
      };
      if (actionApi.openPopup) {
        await actionApi.openPopup.call(chromeApi.action, { windowId });
      }
    }
  }

  if (current?.id !== undefined && tabs?.remove) {
    await tabs.remove(current.id);
    return;
  }
  globalThis.close?.();
}

function useScheduleBoundaryClock(day: ScheduleDay): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const nowMs = Date.now();
    const nextBoundary = day.blocks
      .flatMap((block) => [
        zonedDateTimeToEpochMs(day.date, block.startTime, SCHOOL_TIMEZONE) + SCHOOL_BELL_DELAY_MS,
        zonedDateTimeToEpochMs(day.date, block.endTime, SCHOOL_TIMEZONE) + SCHOOL_BELL_DELAY_MS,
      ])
      .filter((boundary) => boundary > nowMs)
      .sort((left, right) => left - right)[0];
    if (nextBoundary === undefined) return undefined;
    const delay = Math.min(2_147_483_647, Math.max(50, nextBoundary - nowMs + 50));
    const timer = window.setTimeout(() => setNow(new Date()), delay);
    return () => window.clearTimeout(timer);
  }, [day, now]);
  return now;
}

function LiveTimeView({
  day,
  week,
  settings,
  cacheState,
  cacheMessage,
  lastSyncedLabel,
  displayMode = 'normal',
  sidePanel = false,
  accountEmail,
  displayName,
}: {
  day: ScheduleDay;
  week: readonly ScheduleDay[];
  settings: UserSettings;
  cacheState: ScheduleCacheState;
  cacheMessage?: string;
  lastSyncedLabel: string;
  displayMode?: 'normal' | 'fullscreen' | 'focus';
  sidePanel?: boolean;
  accountEmail?: string;
  /** Name chosen in the tour; `undefined` while it loads so the greeting does not flicker. */
  displayName?: string | null | undefined;
}) {
  const now = useClock(true, settings.showSeconds ? 1000 : 60_000);
  useLayoutEffect(() => markPopupPerformanceAfterPaint('bellframe:timer-visible'), []);
  const result = evaluateSchedule({
    now,
    timezone: SCHOOL_TIMEZONE,
    calendarDate: day.date,
    isSchoolDay: day.marker.isSchoolDay,
    blocks: day.blocks,
  });

  // Cards (visual style "basic") lays the Time screen out from the sign-in artwork.
  const cards = settings.visualStyle === 'basic' && displayMode === 'normal';
  const hour = schoolHour(now, SCHOOL_TIMEZONE);
  // Students who have not picked a name yet are greeted as "Student".
  const name = displayName ?? FALLBACK_NAME;
  const greeting =
    accountEmail && displayName !== undefined && displayMode === 'normal'
      ? greetingFor(name, hour)
      : undefined;
  const todayDate = getDateInTimeZone(now, SCHOOL_TIMEZONE);

  return (
    <>
      {cards && !sidePanel ? (
        <CardsPopupHome
          day={day}
          week={week}
          todayDate={todayDate}
          result={result}
          settings={settings}
          greeting={greeting}
          cacheState={cacheState}
          cacheMessage={cacheMessage}
          lastSyncedLabel={lastSyncedLabel}
        />
      ) : (
        <TimeView
          day={day}
          week={week}
          result={result}
          settings={settings}
          todayDate={todayDate}
          cacheState={cacheState}
          lastSyncedLabel={lastSyncedLabel}
          {...(greeting
            ? {
                greeting: cards ? (
                  <CardsGreeting salutation={salutationFor(hour)} name={name} />
                ) : (
                  greeting
                ),
              }
            : {})}
          {...(cards ? { nextSlot: <CardsNextBell result={result} settings={settings} /> } : {})}
          className={
            displayMode === 'fullscreen'
              ? 'bellframe-time-view--fullscreen'
              : displayMode === 'focus'
                ? 'bellframe-time-view--focus'
                : ''
          }
          {...(cacheMessage ? { cacheMessage } : {})}
        />
      )}
      <p className="sr-only" aria-live="polite">
        {getPersonalizedScheduleStatusText(result, settings)}
      </p>
    </>
  );
}

function FocusOnlyTime({
  day,
  settings,
  onExitFocus,
}: {
  day: ScheduleDay;
  settings: UserSettings;
  onExitFocus: () => void;
}) {
  const now = useClock(true, settings.showSeconds ? 1000 : 60_000);
  const result = evaluateSchedule({
    now,
    timezone: SCHOOL_TIMEZONE,
    calendarDate: day.date,
    isSchoolDay: day.marker.isSchoolDay,
    blocks: day.blocks,
  });
  const countdown = formatPopupCountdown(result.secondsRemaining, settings.showSeconds) ?? '--:--';

  return (
    <main className="focus-only-shell" aria-label="Focus mode time remaining">
      <p className="focus-only-shell__timer" aria-label={`${countdown} remaining`}>
        {countdown}
      </p>
      <button
        className="focus-only-shell__exit"
        type="button"
        onClick={onExitFocus}
        aria-label="Exit focus mode"
      >
        Exit focus
      </button>
    </main>
  );
}

function LiveScheduleView({
  day,
  settings,
  todayDate,
  motionDirection,
  onPreviousDay,
  onNextDay,
  onToday,
}: {
  day: ScheduleDay;
  settings: UserSettings;
  todayDate: string;
  motionDirection: ScheduleMotionDirection;
  onPreviousDay?: () => void;
  onNextDay?: () => void;
  onToday: () => void;
}) {
  const now = useScheduleBoundaryClock(day);
  const result = evaluateSchedule({
    now,
    timezone: SCHOOL_TIMEZONE,
    calendarDate: day.date,
    isSchoolDay: day.marker.isSchoolDay,
    blocks: day.blocks,
  });
  return (
    <Suspense fallback={<PanelLoading label="Loading schedule…" />}>
      <LazyScheduleDayList
        key={day.date}
        day={day}
        result={result}
        settings={settings}
        isToday={day.date === todayDate}
        className={`bellframe-schedule--${motionDirection}`}
        onToday={onToday}
        {...(onPreviousDay ? { onPreviousDay } : {})}
        {...(onNextDay ? { onNextDay } : {})}
      />
    </Suspense>
  );
}

function PanelLoading({ label }: { label: string }) {
  return (
    <div
      className="state-shell state-shell--loading"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <RefreshCw className="is-spinning" aria-hidden="true" />
      <strong>{label}</strong>
    </div>
  );
}

function SettingsLoadingOverlay({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="settings-loading-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="settings-loading-status" role="status" aria-live="polite" aria-busy="true">
        <RefreshCw className="is-spinning" aria-hidden="true" />
        <strong>Loading settings…</strong>
      </div>
    </div>
  );
}

function DivisionSwitch({
  settings,
  onSettingsChange,
}: {
  settings: UserSettings;
  onSettingsChange: (settings: UserSettings) => void;
}) {
  const middleSchool = settings.division === 'ms';
  return (
    <button
      className="division-switch"
      type="button"
      data-division={settings.division}
      aria-label={
        middleSchool
          ? 'Middle School schedule. Switch to Upper School'
          : 'Upper School schedule. Switch to Middle School'
      }
      onClick={() => onSettingsChange({ ...settings, division: middleSchool ? 'us' : 'ms' })}
    >
      <span data-active={!middleSchool}>US</span>
      <span data-active={middleSchool}>MS</span>
    </button>
  );
}

function AppFrame({
  activeTab,
  settings,
  appearance,
  backgroundImage,
  fullscreen,
  sidePanel,
  launchSurfaceChanging,
  focusMode,
  motionDirection,
  onTabChange,
  onTabIntent,
  onOpenSettings,
  onOpenFullscreen,
  onCloseFullscreen,
  onToggleLaunchSurface,
  onToggleFocusMode,
  divisionSwitch,
  children,
}: {
  activeTab: BellframeTab;
  settings: UserSettings;
  appearance: PopupAppearance;
  backgroundImage: PopupBackgroundImage | null;
  fullscreen: boolean;
  sidePanel: boolean;
  launchSurfaceChanging: boolean;
  focusMode: boolean;
  motionDirection: TabMotionDirection;
  onTabChange: (tab: BellframeTab) => void;
  onTabIntent: (tab: BellframeTab) => void;
  onOpenSettings: () => void;
  onOpenFullscreen: () => void;
  onCloseFullscreen: () => void;
  onToggleLaunchSurface: () => void;
  onToggleFocusMode: () => void;
  divisionSwitch?: ReactNode;
  children: ReactNode;
}) {
  const headerActions = (
    <div className="extension-header-actions">
      {divisionSwitch}
      <button
        className="bellframe-icon-button extension-header-action"
        type="button"
        data-tour="launch-surface"
        onClick={onToggleLaunchSurface}
        disabled={fullscreen || launchSurfaceChanging}
        aria-pressed={sidePanel}
        aria-label={
          fullscreen
            ? 'Launch mode cannot be changed in fullscreen'
            : sidePanel
              ? 'Open as popup from now on'
              : 'Open in side panel from now on'
        }
        title={
          fullscreen
            ? 'Exit fullscreen to change launch mode'
            : sidePanel
              ? 'Use popup by default'
              : 'Use side panel by default'
        }
      >
        <Copy aria-hidden="true" strokeWidth={2.25} />
      </button>
      <button
        className="bellframe-icon-button extension-header-action"
        type="button"
        data-tour="focus-mode"
        onClick={onToggleFocusMode}
        aria-pressed={focusMode}
        aria-label={focusMode ? 'Exit focus mode' : 'Enter focus mode'}
        title={focusMode ? 'Exit focus mode' : 'Focus mode'}
      >
        <Focus aria-hidden="true" strokeWidth={2.25} />
      </button>
      <button
        className="bellframe-icon-button extension-header-action"
        type="button"
        data-tour="fullscreen"
        onClick={fullscreen ? onCloseFullscreen : onOpenFullscreen}
        aria-label={fullscreen ? 'Close fullscreen view' : 'Open fullscreen view'}
        title={fullscreen ? 'Close fullscreen view' : 'Fullscreen'}
      >
        {fullscreen ? (
          <Minimize2 aria-hidden="true" strokeWidth={2.25} />
        ) : (
          <Maximize2 aria-hidden="true" strokeWidth={2.25} />
        )}
      </button>
    </div>
  );
  const hasBackgroundImage = Boolean(backgroundImage);

  return (
    <section
      className={`bellframe-root bellframe-popup extension-shell ${
        fullscreen ? 'extension-shell--fullscreen' : ''
      } ${sidePanel ? 'extension-shell--side-panel' : ''}`.trim()}
      data-theme={resolveVisualStyleTheme(settings)}
      data-visual-style={settings.visualStyle}
      data-active-tab={activeTab}
      data-background-image={hasBackgroundImage ? 'true' : 'false'}
      data-reduced-motion={settings.reducedMotion ? 'true' : 'false'}
      style={popupAppearanceStyle(appearance, backgroundImage?.dataUrl)}
      aria-label="Bellframe"
    >
      <BellframeHeader
        schoolName={SCHOOL_NAME}
        onOpenSettings={onOpenSettings}
        actions={headerActions}
      />
      <main
        className={`bellframe-popup__body extension-panel extension-panel--${activeTab}`}
        key={activeTab}
        id={`extension-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`extension-tab-${activeTab}`}
        data-motion-direction={motionDirection}
        tabIndex={0}
      >
        {children}
      </main>
      <BottomTabs
        activeTab={activeTab}
        onTabChange={onTabChange}
        onTabIntent={onTabIntent}
        idPrefix="extension"
      />
    </section>
  );
}

function AuthenticatedApp({
  session,
  settings,
  initialCache,
  onSettingsChange,
  onPersonalPeriodNamesSave,
  onSettingsReset,
  persistenceStatus,
  onSignOut,
  onAuthExpired,
  tourHeld = false,
}: {
  session: ExtensionSession;
  settings: UserSettings;
  initialCache: ScheduleCache | null;
  onSettingsChange: (settings: UserSettings) => void;
  onPersonalPeriodNamesSave: (names: PersonalPeriodNames) => void;
  onSettingsReset: () => Promise<void>;
  persistenceStatus: SettingsPersistenceStatus;
  onSignOut: () => void;
  onAuthExpired: () => void;
  /** The version splash is up; the tour waits for it to fade out. */
  tourHeld?: boolean;
}) {
  const schedule = useSchedule(session, onAuthExpired, initialCache);
  const fullscreen = isFullscreenMode();
  const sidePanel = isSidePanelMode();
  const [activeTab, setActiveTab] = useState<BellframeTab>(
    settings.focusMode ? 'time' : settings.defaultTab,
  );
  const [tabMotionDirection, setTabMotionDirection] = useState<TabMotionDirection>('forward');
  const [scheduleMotionDirection, setScheduleMotionDirection] =
    useState<ScheduleMotionDirection>('next');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsRequested, setSettingsRequested] = useState(false);
  const [widgetsReady, setWidgetsReady] = useState(false);
  const [launchSurfaceChanging, setLaunchSurfaceChanging] = useState(false);
  const settingsCloseTimeout = useRef<number | null>(null);
  const fullscreenLaunchStarted = useRef(false);
  const todayDate = getDateInTimeZone(new Date(), SCHOOL_TIMEZONE);
  const [selectedDate, setSelectedDate] = useState(todayDate);
  const publishedWeek = schedule.snapshot?.data;
  // Every view reads the chosen division's blocks; personal names follow periods, not divisions.
  const week = useMemo(
    () =>
      publishedWeek && settings.division === 'ms'
        ? {
            ...publishedWeek,
            days: publishedWeek.days.map((day) => ({
              ...day,
              blocks: blocksForDivision(day, 'ms'),
            })),
          }
        : publishedWeek,
    [publishedWeek, settings.division],
  );
  const themes = week?.themes ?? [];
  const [backgroundImage, setBackgroundImage] = useState<PopupBackgroundImage | null>(null);
  const [tour, setTour] = useState<{ name: TourName; start: number; refresh?: boolean } | null>(
    null,
  );
  const [displayName, setDisplayName] = useState<string | null | undefined>(undefined);
  const finishedTours = useRef(new Set<TourName>());
  // The full tour is for the default side panel; popup and fullscreen get a short widget tour.
  const tourCandidate: TourName | null =
    !schedule.snapshot || settings.focusMode || tourHeld
      ? null
      : sidePanel
        ? 'sidePanelTour'
        : activeTab === 'time' && widgetsReady
          ? 'widgetTour'
          : null;

  useEffect(() => {
    if (!tourCandidate || tour || finishedTours.current.has(tourCandidate)) return undefined;
    let active = true;
    void readOnboarding()
      .then((state) => {
        if (active && !state[tourCandidate]) {
          setTour({ name: tourCandidate, start: state.progress[tourCandidate] ?? 0 });
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [tourCandidate, tour]);

  useEffect(() => {
    let active = true;
    void readDisplayName()
      .then((name) => {
        if (active) setDisplayName(name);
      })
      .catch(() => {
        if (active) setDisplayName(null);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.dyslexicFont) root.setAttribute('data-dyslexic-font', '');
    else root.removeAttribute('data-dyslexic-font');
    return () => root.removeAttribute('data-dyslexic-font');
  }, [settings.dyslexicFont]);

  useEffect(() => {
    if (settings.visualStyle === 'neo') {
      return undefined;
    }
    let active = true;
    void import('../storage/background-image').then(async (module) => {
      const stored = await module.readPopupBackgroundImage();
      if (active) setBackgroundImage(stored);
    });
    return () => {
      active = false;
    };
  }, [settings.visualStyle]);

  useEffect(() => {
    if (!schedule.snapshot) return;
    const persist = () => {
      void import('./startup-record').then(({ writePopupStartupSnapshot }) =>
        writePopupStartupSnapshot(
          session,
          settings,
          schedule.snapshot!.data,
          schedule.snapshot!.fetchedAt,
        ).catch(() => undefined),
      );
    };
    if (typeof requestAnimationFrame !== 'function') {
      const timeout = window.setTimeout(persist, 0);
      return () => window.clearTimeout(timeout);
    }
    const frame = requestAnimationFrame(persist);
    return () => cancelAnimationFrame(frame);
  }, [schedule.snapshot, session, settings]);

  useEffect(() => {
    if (sidePanel || activeTab !== 'time' || widgetsReady) return undefined;
    if (typeof requestAnimationFrame !== 'function') {
      const timeout = window.setTimeout(() => setWidgetsReady(true), 0);
      return () => window.clearTimeout(timeout);
    }
    const frame = requestAnimationFrame(() => setWidgetsReady(true));
    return () => cancelAnimationFrame(frame);
  }, [activeTab, sidePanel, widgetsReady]);

  const launchFullscreen = useCallback(() => {
    if (fullscreenLaunchStarted.current) return;
    fullscreenLaunchStarted.current = true;
    void openOrFocusFullscreenPage(sidePanel ? 'side-panel' : 'popup').catch(() => {
      fullscreenLaunchStarted.current = false;
    });
  }, [sidePanel]);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    if (settingsCloseTimeout.current !== null) {
      window.clearTimeout(settingsCloseTimeout.current);
    }
    settingsCloseTimeout.current = window.setTimeout(() => {
      setSettingsRequested(false);
      settingsCloseTimeout.current = null;
    }, 140);
  }, []);
  const changeTab = useCallback(
    (tab: BellframeTab) => {
      if (tab === activeTab) return;
      const direction =
        TAB_ORDER.indexOf(tab) > TAB_ORDER.indexOf(activeTab) ? 'forward' : 'backward';
      setTabMotionDirection(direction);
      setActiveTab(tab);
      void preloadTab(tab);
    },
    [activeTab],
  );
  const openSettings = useCallback(() => {
    if (settingsCloseTimeout.current !== null) {
      window.clearTimeout(settingsCloseTimeout.current);
      settingsCloseTimeout.current = null;
    }
    setSettingsRequested(true);
    setSettingsOpen(true);
    void loadSettingsDrawer();
  }, []);

  useEffect(
    () => () => {
      if (settingsCloseTimeout.current !== null) {
        window.clearTimeout(settingsCloseTimeout.current);
      }
    },
    [],
  );
  const tourName = tour?.name ?? null;
  const tourSteps = tour
    ? tour.name === 'sidePanelTour'
      ? tour.refresh
        ? SIDE_PANEL_REFRESH
        : SIDE_PANEL_TOUR
      : tour.refresh
        ? WIDGET_REFRESH
        : WIDGET_TOUR
    : null;
  const showTourStep = useCallback(
    (step: TourStep, index: number) => {
      if (step.tab) changeTab(step.tab);
      if (step.settings) openSettings();
      else closeSettings();
      if (!tourName) return;
      // The closing card means the student has seen everything, so the tour is done as soon as
      // it appears; closing the panel there must not bring the tour back.
      const lastStep = index === (tourSteps?.length ?? 0) - 1;
      // Otherwise saved on every step so closing the panel mid-tour resumes at the same place.
      void (lastStep ? completeOnboarding(tourName) : saveTourProgress(tourName, index)).catch(
        () => undefined,
      );
    },
    [changeTab, closeSettings, openSettings, tourName, tourSteps],
  );
  const restartTour = useCallback(() => {
    closeSettings();
    changeTab('time');
    setTour({ name: sidePanel ? 'sidePanelTour' : 'widgetTour', start: 0, refresh: true });
  }, [changeTab, closeSettings, sidePanel]);
  const chooseDisplayName = useCallback((name: string) => {
    if (!isNameAllowed(name)) return;
    setDisplayName(name);
    void saveDisplayName(name).catch(() => undefined);
  }, []);
  const finishTour = useCallback(() => {
    if (!tourName) return;
    finishedTours.current.add(tourName);
    setTour(null);
    closeSettings();
    if (tourName === 'sidePanelTour') changeTab('time');
    void completeOnboarding(tourName).catch(() => undefined);
  }, [changeTab, closeSettings, tourName]);
  const openFullscreen = useCallback(() => {
    launchFullscreen();
  }, [launchFullscreen]);
  const closeFullscreen = useCallback(() => {
    void closeFullscreenPage(fullscreenReturnSurface());
  }, []);
  const toggleFocusMode = useCallback(() => {
    const nextFocusMode = !settings.focusMode;
    if (nextFocusMode) {
      setTabMotionDirection('backward');
      setActiveTab('time');
    }
    onSettingsChange({ ...settings, focusMode: nextFocusMode });
  }, [onSettingsChange, settings]);
  const toggleLaunchSurface = useCallback(() => {
    if (fullscreen || launchSurfaceChanging) return;
    setLaunchSurfaceChanging(true);
    void switchLaunchSurface(sidePanel ? 'popup' : 'side-panel')
      .catch(() => undefined)
      .finally(() => setLaunchSurfaceChanging(false));
  }, [fullscreen, launchSurfaceChanging, sidePanel]);

  const activeBackgroundImage =
    settings.visualStyle === 'basic' && settings.backgroundImageEnabled ? backgroundImage : null;
  const appearance = createPopupAppearance(
    settings,
    themes,
    activeBackgroundImage,
    globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
  );
  const hasBackgroundImage = Boolean(activeBackgroundImage);

  if (!week || !schedule.snapshot) {
    return (
      <section
        className="bellframe-root bellframe-popup extension-shell"
        data-theme={resolveVisualStyleTheme(settings)}
        data-visual-style={settings.visualStyle}
        data-background-image={hasBackgroundImage ? 'true' : 'false'}
        data-reduced-motion={settings.reducedMotion ? 'true' : 'false'}
        style={popupAppearanceStyle(appearance, activeBackgroundImage?.dataUrl)}
      >
        <BellframeHeader schoolName={SCHOOL_NAME} className="bellframe-header--no-settings" />
        <main className="state-shell" aria-busy={schedule.phase === 'loading'}>
          {schedule.phase === 'loading' ? (
            <>
              <RefreshCw className="is-spinning" aria-hidden="true" />
              <strong>Loading schedule…</strong>
            </>
          ) : (
            <>
              <strong>Schedule unavailable</strong>
              <p>{schedule.error ?? 'No published schedule for this week.'}</p>
              <button
                className="primary-button primary-button--compact"
                type="button"
                onClick={() => void schedule.refresh()}
              >
                Try again
              </button>
            </>
          )}
          <p className="state-account">
            {session.isPublic
              ? 'Public schedule access is enabled'
              : `Signed in as ${session.user.email}`}
          </p>
          {!session.isPublic ? (
            <button className="text-button danger-text" type="button" onClick={onSignOut}>
              Sign out
            </button>
          ) : null}
        </main>
      </section>
    );
  }

  const today = findDay(week, todayDate) ?? week.days[0] ?? null;
  const selected = findDay(week, selectedDate) ?? today;
  if (!today || !selected) return null;

  if (settings.focusMode && activeTab === 'time') {
    return (
      <div
        className="bellframe-root extension-layer extension-layer--focus-only"
        data-theme="light"
        data-visual-style="focus"
        data-background-image="false"
        data-fullscreen={fullscreen ? 'true' : 'false'}
        data-reduced-motion={settings.reducedMotion ? 'true' : 'false'}
      >
        <FocusOnlyTime day={today} settings={settings} onExitFocus={toggleFocusMode} />
      </div>
    );
  }
  const selectedIndex = week.days.findIndex((day) => day.date === selected.date);
  const previous = selectedIndex > 0 ? week.days[selectedIndex - 1] : undefined;
  const next =
    selectedIndex >= 0 && selectedIndex < week.days.length - 1
      ? week.days[selectedIndex + 1]
      : undefined;
  const cacheState: ScheduleCacheState =
    schedule.phase === 'refreshing'
      ? 'syncing'
      : schedule.snapshot.stale
        ? 'stale'
        : schedule.snapshot.source === 'offline'
          ? 'offline'
          : schedule.snapshot.source === 'cache'
            ? 'live'
            : 'live';
  const lastSyncedLabel = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(schedule.snapshot.fetchedAt);

  let content: ReactNode;
  if (activeTab === 'schedule') {
    content = (
      <LiveScheduleView
        day={selected}
        settings={settings}
        todayDate={todayDate}
        motionDirection={scheduleMotionDirection}
        onToday={() => {
          setScheduleMotionDirection(selected.date > today.date ? 'previous' : 'next');
          setSelectedDate(today.date);
        }}
        {...(previous
          ? {
              onPreviousDay: () => {
                setScheduleMotionDirection('previous');
                setSelectedDate(previous.date);
              },
            }
          : {})}
        {...(next
          ? {
              onNextDay: () => {
                setScheduleMotionDirection('next');
                setSelectedDate(next.date);
              },
            }
          : {})}
      />
    );
  } else if (activeTab === 'widgets') {
    content = (
      <Suspense fallback={<PanelLoading label="Loading widgets…" />}>
        <LazyWidgetsTab
          quickLinks={week.quickLinks}
          settings={settings}
          onSettingsChange={onSettingsChange}
        />
      </Suspense>
    );
  } else if (activeTab === 'personalization') {
    content = (
      <Suspense fallback={<PanelLoading label="Loading personalization…" />}>
        <LazyPersonalizationTab
          settings={settings}
          themes={themes}
          backgroundImage={backgroundImage}
          onChange={onSettingsChange}
          onPersonalPeriodNamesSave={onPersonalPeriodNamesSave}
          onBackgroundImageChange={setBackgroundImage}
          persistenceStatus={persistenceStatus}
        />
      </Suspense>
    );
  } else {
    // The Cards popup fills the Time tab with its own schedule card instead of the widget rail.
    const cardsPopup = settings.visualStyle === 'basic' && !sidePanel && !fullscreen;
    const timePanel = (
      <div className="time-workspace__timer" key="timer">
        <LiveTimeView
          day={today}
          week={week.days}
          settings={settings}
          cacheState={cacheState}
          lastSyncedLabel={lastSyncedLabel}
          displayMode={fullscreen ? 'fullscreen' : 'normal'}
          sidePanel={sidePanel}
          {...(session.isPublic ? {} : { accountEmail: session.user.email, displayName })}
          {...((schedule.snapshot.message ?? schedule.error)
            ? { cacheMessage: schedule.snapshot.message ?? schedule.error ?? '' }
            : {})}
        />
      </div>
    );
    const widgetPanel =
      !sidePanel && widgetsReady && !cardsPopup ? (
        <Suspense fallback={null} key="widgets">
          <LazyTimeWidgets
            settings={settings}
            quickLinks={week.quickLinks}
            onSettingsChange={onSettingsChange}
          />
        </Suspense>
      ) : null;
    content = (
      <div className="time-workspace">
        {widgetPanel}
        {timePanel}
      </div>
    );
  }

  return (
    <div
      className="bellframe-root extension-layer"
      data-theme={resolveVisualStyleTheme(settings)}
      data-visual-style={settings.visualStyle}
      data-background-image={hasBackgroundImage ? 'true' : 'false'}
      data-reduced-motion={settings.reducedMotion ? 'true' : 'false'}
      style={popupAppearanceStyle(appearance, activeBackgroundImage?.dataUrl)}
    >
      <AppFrame
        activeTab={activeTab}
        settings={settings}
        appearance={appearance}
        backgroundImage={activeBackgroundImage}
        fullscreen={fullscreen}
        sidePanel={sidePanel}
        launchSurfaceChanging={launchSurfaceChanging}
        focusMode={settings.focusMode}
        motionDirection={tabMotionDirection}
        onTabChange={changeTab}
        onTabIntent={(tab) => void preloadTab(tab)}
        onOpenSettings={openSettings}
        onOpenFullscreen={openFullscreen}
        onCloseFullscreen={closeFullscreen}
        onToggleLaunchSurface={toggleLaunchSurface}
        onToggleFocusMode={toggleFocusMode}
        divisionSwitch={<DivisionSwitch settings={settings} onSettingsChange={onSettingsChange} />}
      >
        {session.isMock ? <p className="mock-ribbon">Development mock account</p> : null}
        {content}
      </AppFrame>
      {settingsRequested ? (
        <Suspense fallback={<SettingsLoadingOverlay onClose={closeSettings} />}>
          <LazySettingsDrawer
            accountEmail={session.user.email}
            onSignOut={onSignOut}
            open={settingsOpen}
            schedule={schedule.snapshot}
            refreshing={schedule.phase === 'refreshing'}
            refreshError={schedule.error}
            onBackgroundImageChange={setBackgroundImage}
            onRefresh={() => void schedule.refresh()}
            onReset={onSettingsReset}
            onClose={closeSettings}
            onRestartTour={settings.focusMode ? undefined : restartTour}
            onNameChange={chooseDisplayName}
            {...(displayName ? { name: displayName } : {})}
            tourActive={tour !== null}
          />
        </Suspense>
      ) : null}
      {tour ? (
        <Suspense fallback={null}>
          <LazyTour
            steps={tourSteps ?? WIDGET_TOUR}
            initialIndex={tour.start}
            label={tour.name === 'sidePanelTour' ? 'Bellframe tour' : 'Widgets tour'}
            reducedMotion={settings.reducedMotion}
            onStep={showTourStep}
            onName={chooseDisplayName}
            {...(displayName ? { name: displayName } : {})}
            onFinish={finishTour}
          />
        </Suspense>
      ) : null}
    </div>
  );
}

export function App({
  initialBootstrap = null,
}: {
  initialBootstrap?: LocalPopupBootstrap | null;
}) {
  const fullscreenSurface = isFullscreenMode();
  const sidePanelSurface = isSidePanelMode();
  const auth = useAuth(initialBootstrap);
  useLayoutEffect(() => {
    markPopupPerformance('bellframe:react-mounted');
    const stopShellMark = markPopupPerformanceAfterPaint('bellframe:shell-visible');
    const stopInteractiveMark = markPopupPerformanceAfterPaint('bellframe:interactive');
    return () => {
      stopShellMark();
      stopInteractiveMark();
    };
  }, []);
  useLayoutEffect(() => {
    const pageClass = fullscreenSurface
      ? 'extension-fullscreen-page'
      : sidePanelSurface
        ? 'extension-side-panel-page'
        : null;
    if (!pageClass) return undefined;
    document.documentElement.classList.add(pageClass);
    document.body.classList.add(pageClass);
    return () => {
      document.documentElement.classList.remove(pageClass);
      document.body.classList.remove(pageClass);
    };
  }, [fullscreenSurface, sidePanelSurface]);
  const preferences = useSettings(auth.bootstrap?.settings ?? null);
  const [versionSplash, setVersionSplash] = useState(false);
  const previousAuthState = useRef(auth.status.state);
  useEffect(() => {
    // Show the release splash once after sign-in.
    if (previousAuthState.current === 'signing-in' && auth.status.state === 'authenticated') {
      void claimVersionSplash()
        .then((show) => {
          if (show) setVersionSplash(true);
        })
        .catch(() => undefined);
    }
    previousAuthState.current = auth.status.state;
  }, [auth.status.state]);
  const hideVersionSplash = useCallback(() => setVersionSplash(false), []);
  const logout = auth.logout;
  const expire = auth.expire;
  const signOut = useCallback(() => {
    void logout();
  }, [logout]);
  const expireSession = useCallback(() => {
    void expire();
  }, [expire]);

  return (
    <>
      <AuthGate
        status={auth.status}
        onSignIn={(options) => void auth.login(options)}
        onRetry={() => void auth.check()}
        theme={resolveVisualStyleTheme(preferences.settings)}
        visualStyle={preferences.settings.visualStyle}
        reducedMotion={preferences.settings.reducedMotion}
        fullscreen={isFullscreenMode()}
      >
        {auth.status.state === 'authenticated' && preferences.ready ? (
          <AuthenticatedApp
            session={auth.status.session}
            settings={preferences.settings}
            initialCache={auth.bootstrap?.scheduleCache ?? null}
            onSettingsChange={preferences.update}
            onPersonalPeriodNamesSave={(names) => {
              void preferences.savePersonalNames(names).catch(() => undefined);
            }}
            onSettingsReset={preferences.reset}
            persistenceStatus={preferences.persistenceStatus}
            onSignOut={signOut}
            onAuthExpired={expireSession}
            tourHeld={versionSplash}
          />
        ) : (
          <main
            className="bellframe-root auth-shell auth-shell--checking"
            data-theme={resolveVisualStyleTheme(preferences.settings)}
            data-visual-style={preferences.settings.visualStyle}
            data-reduced-motion={preferences.settings.reducedMotion ? 'true' : 'false'}
            aria-busy="true"
          >
            <div className="auth-card auth-card--checking">
              <BellframeMark className="auth-checking-mark" />
              <div className="auth-copy auth-copy--checking">
                <h1>Bellframe is almost ready</h1>
                <p>Loading your schedule…</p>
              </div>
              <span className="auth-loader" aria-hidden="true">
                <span />
              </span>
            </div>
          </main>
        )}
      </AuthGate>
      {versionSplash && auth.status.state === 'authenticated' ? (
        <Suspense fallback={null}>
          <LazyVersionSplash
            reducedMotion={preferences.settings.reducedMotion}
            onDone={hideVersionSplash}
          />
        </Suspense>
      ) : null}
    </>
  );
}
