import type { BellframeTab } from '@bellframe/ui';

export type TourStep = {
  id: string;
  title: string;
  body: string;
  /** CSS selector to spotlight; omitted for centered steps. */
  target?: string;
  /** Tab to show while this step is active. */
  tab?: BellframeTab;
  /** Whether the settings drawer is open for this step. */
  settings?: boolean;
  /** Required steps cannot be skipped. */
  required?: boolean;
  /** A name step asks what to call the student instead of pointing at the UI. A `{name}` in
   * the title is replaced with the chosen name. */
  kind?: 'name';
  /** Decorative emoji shown before the title. */
  emoji?: string;
};

/** Skip jumps past the run of optional steps to the next required one, or ends the tour. */
export function skipTarget(steps: readonly TourStep[], index: number): number {
  const next = steps.findIndex((step, i) => i > index && step.required);
  return next === -1 ? steps.length : next;
}

export const SIDE_PANEL_TOUR: readonly TourStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to Bellframe',
    emoji: '🎉',
    body: 'What should we call you? Your name appears in the greeting on the Time tab.',
    tab: 'time',
    kind: 'name',
  },
  {
    id: 'launch-surface',
    title: 'Side panel or popup',
    body: 'Switch how Bellframe opens when you click its icon: beside your work in the side panel, or as a popup.',
    target: '[data-tour="launch-surface"]',
    tab: 'time',
    required: true,
  },
  {
    id: 'focus-mode',
    title: 'Focus mode',
    body: 'Shows only a big, distraction-free countdown. Press it again or Exit focus to come back.',
    target: '[data-tour="focus-mode"]',
    tab: 'time',
    required: true,
  },
  {
    id: 'fullscreen',
    title: 'Fullscreen tab',
    body: 'Opens Bellframe in its own tab with widgets beside the timer. The tab title shows the live countdown.',
    target: '[data-tour="fullscreen"]',
    tab: 'time',
    required: true,
  },
  {
    id: 'settings',
    title: 'Settings',
    body: 'Refresh the schedule, see your account, sign out, or reset preferences.',
    target: '.bellframe-header__settings',
    tab: 'time',
    required: true,
  },
  {
    id: 'tab-schedule',
    title: 'Schedule',
    body: 'See every block for today, and step through the other days of the week.',
    target: '[data-bellframe-tab="schedule"]',
    tab: 'schedule',
    required: true,
  },
  {
    id: 'schedule-view',
    title: 'Your day, block by block',
    body: 'Each class with its start and end time. The current block is marked, and you can switch days to plan ahead.',
    target: '.bellframe-schedule',
    tab: 'schedule',
    required: true,
  },
  {
    id: 'tab-widgets',
    title: 'Widgets',
    body: 'Handy school tools: lightning alerts, calculators, a focus timer, a unit converter, and house points.',
    target: '[data-bellframe-tab="widgets"]',
    tab: 'widgets',
    required: true,
  },
  {
    id: 'widget-picker',
    title: 'Pick a widget',
    body: 'Choose which tool to show here.',
    target: '[data-tour="widget-picker"]',
    tab: 'widgets',
  },
  {
    id: 'widget-pin',
    title: 'Always on',
    body: 'Pin a widget so it stays open beside the timer in popup and fullscreen views.',
    target: '[data-tour="widget-pin"]',
    tab: 'widgets',
  },
  {
    id: 'tab-personalize',
    title: 'Personalize',
    body: 'Make Bellframe yours: themes, class names, and how time is shown.',
    target: '[data-bellframe-tab="personalization"]',
    tab: 'personalization',
    required: true,
  },
  {
    id: 'appearance',
    title: 'Themes',
    body: 'Pick a theme style and color scheme. Changes apply instantly and stay on this device.',
    target: '[data-tour="appearance"]',
    tab: 'personalization',
    required: true,
  },
  {
    id: 'my-classes',
    title: 'My classes',
    body: 'Name periods 1–7 after your classes. Blank names keep the official labels.',
    target: '[data-tour="my-classes"]',
    tab: 'personalization',
  },
  {
    id: 'finish',
    title: 'You’re all set, {name}!',
    emoji: '🎉',
    body: 'Pin Bellframe from the puzzle-piece menu at the top right of Chrome so your schedule is one click away.',
    tab: 'time',
  },
];

export const WIDGET_TOUR: readonly TourStep[] = [
  {
    id: 'widget-rail',
    title: 'Widgets live here',
    body: 'In popup and fullscreen views, school tools sit right beside your timer.',
    target: '[data-tour="widget-rail"]',
  },
  {
    id: 'widget-list',
    title: 'Open a widget',
    body: 'Click an icon to open that tool. Click it again to close it.',
    target: '[data-tour="widget-list"]',
  },
  {
    id: 'widget-always-on',
    title: 'Pin and unpin',
    body: 'Turn on the pin to keep the open widget showing every time. Turn it off to unpin it.',
    target: '[data-tour="widget-always-on"]',
  },
];

/** The opening card of a replayed tour: a greeting instead of the name question. */
const REFRESH_INTRO: TourStep = {
  id: 'refresh',
  title: 'Hey {name}, let’s refresh your skills!',
  emoji: '👋',
  body: 'Here’s a quick walk through what Bellframe can do.',
  tab: 'time',
};

export const SIDE_PANEL_REFRESH: readonly TourStep[] = [REFRESH_INTRO, ...SIDE_PANEL_TOUR.slice(1)];
export const WIDGET_REFRESH: readonly TourStep[] = [REFRESH_INTRO, ...WIDGET_TOUR];
