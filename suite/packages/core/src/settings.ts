import {
  PersonalPeriodNamesSchema,
  UserSettingsSchema,
  WidgetIdSchema,
  type ExtensionTheme,
  type PersonalPeriod,
  type PersonalPeriodNames,
  type ScheduleBlock,
  type UserSettings,
  type WidgetLayoutSettings,
} from './contracts';
import {
  CURRENT_USER_SETTINGS_SCHEMA_VERSION,
  MAX_PERSONAL_PERIOD_NAME_LENGTH,
  PERSONAL_PERIODS,
} from './constants';
import type { ScheduleEngineResult } from './schedule-engine';

export const EMPTY_PERSONAL_PERIOD_NAMES: PersonalPeriodNames = {
  '1': '',
  '2': '',
  '3': '',
  '4': '',
  '5': '',
  '6': '',
  '7': '',
};

export const DEFAULT_USER_SETTINGS: UserSettings = {
  schemaVersion: CURRENT_USER_SETTINGS_SCHEMA_VERSION,
  theme: 'light',
  visualStyle: 'neo',
  timeFormat: '12h',
  showSeconds: true,
  reducedMotion: false,
  defaultTab: 'time',
  widgetLayout: {
    drawerCollapsed: false,
    pinned: ['lightning-alert'],
    splitRatio: 0.5,
  },
  focusMode: false,
  fullscreenMode: false,
  autoRefresh: true,
  accentColor: null,
  backgroundColor: null,
  backgroundImageEnabled: false,
  dyslexicFont: false,
  division: 'us',
  notifications: {
    enabled: false,
    beforeBlockEndMinutes: 5,
    passingPeriod: false,
    upcomingBlockMinutes: 2,
  },
  personalPeriodNames: { ...EMPTY_PERSONAL_PERIOD_NAMES },
};

export const BUILT_IN_THEME_PRESETS = [
  {
    presetKey: 'light',
    name: 'Light',
    tokens: {
      accent: '#246BFE',
      background: '#F6F8FC',
      surface: '#FFFFFF',
      primaryText: '#071A39',
      secondaryText: '#52627A',
      border: '#D9E1EE',
      success: '#137A48',
      warning: '#9A5C00',
      error: '#B42318',
    },
  },
  {
    presetKey: 'dark',
    name: 'Dark',
    tokens: {
      accent: '#4B9CFF',
      background: '#07101D',
      surface: '#0D1929',
      primaryText: '#F6F9FF',
      secondaryText: '#AEBBC9',
      border: '#2A3A4F',
      success: '#58D89A',
      warning: '#FFC35A',
      error: '#FF8D85',
    },
  },
  {
    presetKey: 'nord',
    name: 'Nord',
    tokens: {
      accent: '#88C0D0',
      background: '#2E3440',
      surface: '#3B4252',
      primaryText: '#ECEFF4',
      secondaryText: '#D8DEE9',
      border: '#4C566A',
      success: '#A3BE8C',
      warning: '#EBCB8B',
      error: '#BF616A',
    },
    isEnabled: true,
  },
  {
    presetKey: 'dracula',
    name: 'Dracula',
    tokens: {
      accent: '#BD93F9',
      background: '#282A36',
      surface: '#343746',
      primaryText: '#F8F8F2',
      secondaryText: '#C5C8D6',
      border: '#525568',
      success: '#50FA7B',
      warning: '#F1FA8C',
      error: '#FF5555',
    },
    isEnabled: true,
  },
  {
    presetKey: 'solarized-dark',
    name: 'Solarized Dark',
    tokens: {
      accent: '#2AA198',
      background: '#002B36',
      surface: '#073642',
      primaryText: '#FDF6E3',
      secondaryText: '#93A1A1',
      border: '#586E75',
      success: '#859900',
      warning: '#B58900',
      error: '#DC322F',
    },
    isEnabled: true,
  },
] as const;

export type BuiltInThemePreset = (typeof BUILT_IN_THEME_PRESETS)[number];

export const FEATURED_COLOR_SCHEMES = BUILT_IN_THEME_PRESETS.slice(2).map((preset, sortOrder) => ({
  ...preset,
  id: preset.presetKey,
  isEnabled: true,
  sortOrder,
})) as readonly (ExtensionTheme & { presetKey: NonNullable<ExtensionTheme['presetKey']> })[];

export function resolveVisualStyleTheme(
  settings: Pick<UserSettings, 'theme' | 'visualStyle'>,
): string {
  // Cards offers Light and Dark only; other saved schemes still apply to Neumorphism.
  if (settings.visualStyle === 'basic') return settings.theme === 'dark' ? 'dark' : 'light';
  return settings.theme;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function normalizeWidgetLayout(input: unknown): WidgetLayoutSettings {
  const source = isRecord(input) ? input : {};
  const rawPinned = Array.isArray(source.pinned)
    ? source.pinned
    : DEFAULT_USER_SETTINGS.widgetLayout.pinned;
  const pinned: WidgetLayoutSettings['pinned'] = [];
  for (const candidate of rawPinned) {
    const parsed = WidgetIdSchema.safeParse(candidate);
    if (!parsed.success || pinned.includes(parsed.data)) continue;
    pinned.push(parsed.data);
    if (pinned.length === 2) break;
  }
  const splitRatio =
    typeof source.splitRatio === 'number' && Number.isFinite(source.splitRatio)
      ? Math.min(0.65, Math.max(0.35, source.splitRatio))
      : DEFAULT_USER_SETTINGS.widgetLayout.splitRatio;
  return {
    drawerCollapsed:
      typeof source.drawerCollapsed === 'boolean'
        ? source.drawerCollapsed
        : DEFAULT_USER_SETTINGS.widgetLayout.drawerCollapsed,
    pinned,
    splitRatio,
  };
}

export function migrateUserSettings(input: unknown): UserSettings {
  const current = UserSettingsSchema.safeParse(input);
  if (current.success) {
    return current.data;
  }
  if (!isRecord(input)) return structuredClone(DEFAULT_USER_SETTINGS);

  const notificationInput = isRecord(input.notifications) ? input.notifications : {};
  const personalPeriodNames = normalizePersonalPeriodNames(input.personalPeriodNames);
  const widgetLayout = normalizeWidgetLayout(input.widgetLayout);
  const candidate: UserSettings = {
    schemaVersion: CURRENT_USER_SETTINGS_SCHEMA_VERSION,
    theme: normalizeTheme(input.theme),
    visualStyle: normalizeVisualStyle(input.visualStyle),
    timeFormat: input.timeFormat === '24h' ? '24h' : '12h',
    showSeconds:
      typeof input.showSeconds === 'boolean'
        ? input.showSeconds
        : DEFAULT_USER_SETTINGS.showSeconds,
    reducedMotion:
      typeof input.reducedMotion === 'boolean'
        ? input.reducedMotion
        : DEFAULT_USER_SETTINGS.reducedMotion,
    defaultTab:
      input.defaultTab === 'tools'
        ? 'widgets'
        : input.defaultTab === 'schedule' ||
            input.defaultTab === 'widgets' ||
            input.defaultTab === 'personalization'
          ? input.defaultTab
          : DEFAULT_USER_SETTINGS.defaultTab,
    widgetLayout,
    focusMode:
      typeof input.focusMode === 'boolean' ? input.focusMode : DEFAULT_USER_SETTINGS.focusMode,
    fullscreenMode:
      typeof input.fullscreenMode === 'boolean'
        ? input.fullscreenMode
        : DEFAULT_USER_SETTINGS.fullscreenMode,
    autoRefresh:
      typeof input.autoRefresh === 'boolean'
        ? input.autoRefresh
        : DEFAULT_USER_SETTINGS.autoRefresh,
    accentColor: normalizeOptionalHexColor(input.accentColor),
    backgroundColor: normalizeOptionalHexColor(input.backgroundColor),
    dyslexicFont:
      typeof input.dyslexicFont === 'boolean'
        ? input.dyslexicFont
        : DEFAULT_USER_SETTINGS.dyslexicFont,
    division: input.division === 'ms' ? 'ms' : 'us',
    backgroundImageEnabled:
      typeof input.backgroundImageEnabled === 'boolean'
        ? input.backgroundImageEnabled
        : DEFAULT_USER_SETTINGS.backgroundImageEnabled,
    notifications: {
      enabled:
        typeof notificationInput.enabled === 'boolean'
          ? notificationInput.enabled
          : DEFAULT_USER_SETTINGS.notifications.enabled,
      beforeBlockEndMinutes: boundedInteger(
        notificationInput.beforeBlockEndMinutes,
        DEFAULT_USER_SETTINGS.notifications.beforeBlockEndMinutes,
        0,
        60,
      ),
      passingPeriod:
        typeof notificationInput.passingPeriod === 'boolean'
          ? notificationInput.passingPeriod
          : DEFAULT_USER_SETTINGS.notifications.passingPeriod,
      upcomingBlockMinutes: boundedInteger(
        notificationInput.upcomingBlockMinutes,
        DEFAULT_USER_SETTINGS.notifications.upcomingBlockMinutes,
        0,
        60,
      ),
    },
    personalPeriodNames,
  };
  return UserSettingsSchema.parse(candidate);
}

export function normalizePersonalPeriodNames(input: unknown): PersonalPeriodNames {
  const source = isRecord(input) ? input : {};
  const normalized = { ...EMPTY_PERSONAL_PERIOD_NAMES };

  for (const period of PERSONAL_PERIODS) {
    const value = source[period];
    normalized[period] =
      typeof value === 'string' ? value.trim().slice(0, MAX_PERSONAL_PERIOD_NAME_LENGTH) : '';
  }

  return PersonalPeriodNamesSchema.parse(normalized);
}

const PERSONALIZABLE_PERIOD_PATTERN = /^([1-7])P?$/i;

/** Returns a period only when the published block is an unambiguous class. */
export function getPersonalizablePeriod(block: ScheduleBlock): PersonalPeriod | null {
  if (block.type !== 'class' || !block.period) return null;
  const matched = PERSONALIZABLE_PERIOD_PATTERN.exec(block.period.trim())?.[1];
  return matched ? (matched as PersonalPeriod) : null;
}

/** Returns the student's local class name without mutating the published block. */
export function resolvePersonalPeriodName(
  block: ScheduleBlock,
  settings: UserSettings,
): string | null {
  const period = getPersonalizablePeriod(block);
  if (!period) return null;
  const personalName = settings.personalPeriodNames[period].trim();
  return personalName.length > 0 ? personalName : null;
}

export function getPersonalizedBlockName(block: ScheduleBlock, settings: UserSettings): string {
  return resolvePersonalPeriodName(block, settings) ?? block.name;
}

/** Keeps the popup's polite state-transition announcement consistent with visible labels. */
export function getPersonalizedScheduleStatusText(
  result: ScheduleEngineResult,
  settings: UserSettings,
): string {
  if (result.currentBlock?.type === 'class') {
    const displayName = getPersonalizedBlockName(result.currentBlock, settings);
    if (displayName !== result.currentBlock.name) return `${displayName} is in progress`;
  }

  if ((result.state === 'passing' || result.state === 'between-blocks') && result.nextBlock) {
    const displayName = getPersonalizedBlockName(result.nextBlock, settings);
    return `Passing time until ${displayName}`;
  }

  return result.statusText;
}

const boundedInteger = (value: unknown, fallback: number, min: number, max: number): number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
    ? value
    : fallback;

const normalizeOptionalHexColor = (value: unknown): string | null =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim())
    ? value.trim().toUpperCase()
    : null;

const normalizeTheme = (value: unknown): string => {
  if (typeof value !== 'string') return DEFAULT_USER_SETTINGS.theme;
  const normalized = value.trim().slice(0, 100);
  return normalized.length > 0 && normalized !== 'liquid-glass'
    ? normalized
    : DEFAULT_USER_SETTINGS.theme;
};

const normalizeVisualStyle = (value: unknown): UserSettings['visualStyle'] =>
  value === 'basic' || value === 'glass' ? 'basic' : DEFAULT_USER_SETTINGS.visualStyle;

export type BuiltInTheme = 'light' | 'dark';

export function resolveTheme(
  requestedTheme: string,
  publishedThemes: readonly ExtensionTheme[],
  systemPrefersDark: boolean,
): BuiltInTheme | ExtensionTheme {
  const presetKey =
    requestedTheme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : requestedTheme;
  const publishedPreset = publishedThemes.find(
    (theme) => theme.isEnabled && (theme.id === presetKey || theme.presetKey === presetKey),
  );
  if (publishedPreset) return publishedPreset;
  if (requestedTheme === 'light' || requestedTheme === 'dark' || requestedTheme === 'system') {
    return requestedTheme === 'system' ? (presetKey as BuiltInTheme) : requestedTheme;
  }
  return (
    FEATURED_COLOR_SCHEMES.find(
      (theme) => theme.id === requestedTheme || theme.presetKey === requestedTheme,
    ) ??
    publishedThemes.find((theme) => theme.id === requestedTheme && theme.isEnabled) ??
    (systemPrefersDark ? 'dark' : 'light')
  );
}
