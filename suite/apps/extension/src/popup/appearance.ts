import {
  deriveAdaptiveAppearance,
  ensureContrast,
  BUILT_IN_THEME_PRESETS,
  FEATURED_COLOR_SCHEMES,
  mixHexColors,
  relativeLuminance,
  resolveVisualStyleTheme,
  type ExtensionTheme,
  type ThemeTokens,
  type UserSettings,
} from '@bellframe/core';
import type { CSSProperties } from 'react';

import type { PopupBackgroundImage } from '../storage/background-image';

export type PopupAppearanceTokens = {
  background: string;
  surface: string;
  surfaceStrong: string;
  primaryText: string;
  secondaryText: string;
  border: string;
  accent: string;
  accentStrong: string;
  backdrop: string;
  success: string;
  warning: string;
  error: string;
};

export type PopupAppearance = {
  tokens: PopupAppearanceTokens;
  /** Cards: translucent surfaces and glass shadows in place of Neumorphism's raised ones. */
  glass?: true;
  backgroundImagePreview?: string;
  backgroundImageColor?: string;
};

const BASIC_LIGHT_TOKENS = {
  background: '#F6F8FC',
  surface: '#FFFFFF',
  primaryText: '#071A39',
  secondaryText: '#52627A',
  border: '#D9E1EE',
  accent: '#246BFE',
  success: '#137A48',
  warning: '#9A5C00',
  error: '#B42318',
};

const BASIC_DARK_TOKENS = {
  background: '#07101D',
  surface: '#0D1929',
  primaryText: '#F6F9FF',
  secondaryText: '#AEBBC9',
  border: '#2A3A4F',
  accent: '#4B9CFF',
  success: '#58D89A',
  warning: '#FFC35A',
  error: '#FF8D85',
};

const NEO_LIGHT_TOKENS = {
  background: '#EBECF0',
  surface: '#EBECF0',
  primaryText: '#4A5367',
  secondaryText: '#5F6A80',
  border: '#C3C8D3',
  accent: '#1976D2',
  success: '#137A48',
  warning: '#8F5F00',
  error: '#C0213F',
};

/** Neo is soft by design, but text must still clear WCAG AA against its surface. */
function readableNeoTokens<
  T extends {
    background: string;
    primaryText: string;
    secondaryText: string;
    accent: string;
    success: string;
    warning: string;
    error: string;
  },
>(tokens: T): T {
  const { background } = tokens;
  return {
    ...tokens,
    primaryText: ensureContrast(tokens.primaryText, background, 4.5),
    secondaryText: ensureContrast(tokens.secondaryText, background, 4.5),
    accent: ensureContrast(tokens.accent, background, 3),
    success: ensureContrast(tokens.success, background, 3),
    warning: ensureContrast(tokens.warning, background, 3),
    error: ensureContrast(tokens.error, background, 3),
  };
}

function baseTokens(
  settings: UserSettings,
  themes: readonly ExtensionTheme[],
  systemPrefersDark: boolean,
): { tokens: ThemeTokens; isPublishedTheme: boolean } {
  const resolvedTheme = resolveVisualStyleTheme(settings);
  const requestedPreset =
    resolvedTheme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : resolvedTheme;
  const schoolTheme = themes.find(
    (theme) =>
      theme.isEnabled && (theme.id === resolvedTheme || theme.presetKey === requestedPreset),
  );
  if (schoolTheme) return { tokens: schoolTheme.tokens, isPublishedTheme: true };
  if (settings.visualStyle === 'neo' && requestedPreset === 'light') {
    return { tokens: NEO_LIGHT_TOKENS, isPublishedTheme: false };
  }
  const preset = BUILT_IN_THEME_PRESETS.find((item) => item.presetKey === requestedPreset);
  if (preset) return { tokens: preset.tokens, isPublishedTheme: false };
  const featured = FEATURED_COLOR_SCHEMES.find((theme) => theme.id === resolvedTheme);
  if (featured) return { tokens: featured.tokens, isPublishedTheme: false };
  const dark = requestedPreset === 'dark';
  if (settings.visualStyle === 'neo' && !dark) {
    return { tokens: NEO_LIGHT_TOKENS, isPublishedTheme: false };
  }
  return {
    tokens: dark ? BASIC_DARK_TOKENS : BASIC_LIGHT_TOKENS,
    isPublishedTheme: false,
  };
}

function deriveNeoAppearance(base: typeof NEO_LIGHT_TOKENS) {
  if (base === NEO_LIGHT_TOKENS) {
    const adaptive = deriveAdaptiveAppearance(base.background, base.accent);
    return {
      ...adaptive,
      surface: base.surface,
      surfaceStrong: base.surface,
      primaryText: base.primaryText,
      secondaryText: base.secondaryText,
      border: base.border,
      backdrop: base.background,
    };
  }

  const adaptive = deriveAdaptiveAppearance(base.background, base.accent);
  return {
    ...adaptive,
    surface: adaptive.background,
    surfaceStrong: adaptive.background,
  };
}

export function createPopupAppearance(
  settings: UserSettings,
  themes: readonly ExtensionTheme[],
  backgroundImage: PopupBackgroundImage | null = null,
  systemPrefersDark = false,
): PopupAppearance {
  if (settings.visualStyle === 'neo') {
    const { tokens: base, isPublishedTheme } = baseTokens(settings, themes, systemPrefersDark);
    const neoTokens = {
      ...deriveNeoAppearance(base),
      ...(isPublishedTheme
        ? {
            background: base.background,
            surface: base.surface,
            surfaceStrong: base.surface,
            primaryText: base.primaryText,
            secondaryText: base.secondaryText,
            border: base.border,
            accent: base.accent,
            backdrop: base.background,
          }
        : {}),
      success: base.success,
      warning: base.warning,
      error: base.error,
    };
    // School-authored themes are preserved exactly; built-in palettes are corrected for AA.
    return { tokens: isPublishedTheme ? neoTokens : readableNeoTokens(neoTokens) };
  }

  const { tokens: base, isPublishedTheme } = baseTokens(settings, themes, systemPrefersDark);
  const imageEnabled = settings.backgroundImageEnabled && backgroundImage !== null;
  // Cards never uses the personal accent/background colors; only a custom image tints it.
  const adaptiveBackground = imageEnabled
    ? mixHexColors(backgroundImage.fallbackColor, base.background, 0.72)
    : base.background;
  const adaptive = deriveAdaptiveAppearance(adaptiveBackground, base.accent);

  if (isPublishedTheme && !imageEnabled) {
    return {
      glass: true,
      tokens: {
        background: base.background,
        surface: base.surface,
        surfaceStrong: base.surface,
        primaryText: base.primaryText,
        secondaryText: base.secondaryText,
        border: base.border,
        accent: base.accent,
        accentStrong: adaptive.accentStrong,
        backdrop: base.background,
        success: base.success,
        warning: base.warning,
        error: base.error,
      },
    };
  }

  return {
    glass: true,
    tokens: {
      ...adaptive,
      success: base.success,
      warning: base.warning,
      error: base.error,
    },
    ...(imageEnabled
      ? {
          backgroundImagePreview: backgroundImage.previewDataUrl,
          backgroundImageColor: backgroundImage.fallbackColor,
        }
      : {}),
  };
}

/** Cards variables: Neumorphism's layout with translucent surfaces and glass shadows. */
function glassStyle(tokens: PopupAppearanceTokens, dark: boolean): Record<string, string> {
  const glassFill = (color: string) =>
    `color-mix(in srgb, ${color} ${dark ? 52 : 60}%, transparent)`;
  const highlight = dark ? 'rgb(255 255 255 / 16%)' : 'rgb(255 255 255 / 75%)';
  const drop = dark ? 'rgb(0 0 0 / 50%)' : `color-mix(in srgb, ${tokens.accent} 45%, transparent)`;
  const sunk = dark ? 'rgb(0 0 0 / 45%)' : 'rgb(30 50 90 / 24%)';
  return {
    '--cards-solid': tokens.surface,
    '--bellframe-surface': glassFill(tokens.surface),
    '--bellframe-surface-strong': glassFill(tokens.surface),
    '--bellframe-surface-subtle': glassFill(tokens.surface),
    // Secondary text sits on glass over artwork, so it leans toward the primary text color.
    '--bellframe-text-muted': mixHexColors(
      tokens.primaryText,
      tokens.secondaryText,
      dark ? 0.55 : 0.3,
    ),
    '--bellframe-elevation-card': `inset 0 1px 0 ${highlight}, 0 18px 34px -24px ${drop}`,
    '--bellframe-elevation-raised': `inset 0 1px 0 ${highlight}, 0 26px 44px -28px ${drop}`,
    '--bellframe-elevation-key': `inset 0 1px 0 ${highlight}, 0 8px 16px -10px ${drop}`,
    '--bellframe-elevation-inset': `inset 0 1px 3px ${sunk}, inset 0 0 0 1px ${highlight}`,
    '--bellframe-elevation-pressed': `inset 0 2px 6px ${sunk}, inset 0 0 0 1px ${highlight}`,
  };
}

export function popupAppearanceStyle(
  appearance: PopupAppearance,
  fullBackgroundImage?: string,
): CSSProperties {
  const { tokens } = appearance;
  const dark = (relativeLuminance(tokens.background) ?? 1) < 0.35;
  const shadow = mixHexColors('#000000', tokens.background, dark ? 0.5 : 0.2);
  const highlight = mixHexColors('#FFFFFF', tokens.background, dark ? 0.14 : 0.82);
  return {
    '--bellframe-bg': tokens.background,
    '--bellframe-surface': tokens.surface,
    '--bellframe-surface-strong': tokens.surfaceStrong,
    '--bellframe-surface-subtle': tokens.surface,
    '--bellframe-text': tokens.primaryText,
    '--bellframe-text-muted': tokens.secondaryText,
    '--bellframe-border': tokens.border,
    '--bellframe-accent': tokens.accent,
    '--bellframe-accent-strong': tokens.accentStrong,
    '--bellframe-backdrop': tokens.backdrop,
    '--bellframe-success': tokens.success,
    '--bellframe-warning': tokens.warning,
    '--bellframe-danger': tokens.error,
    '--bellframe-neo-shadow-color': shadow,
    '--bellframe-neo-highlight-color': highlight,
    '--bellframe-elevation-card': `6px 6px 12px -4px ${shadow}, -5px -5px 11px -3px ${highlight}`,
    '--bellframe-elevation-inset': `inset -4px -4px 6px -1px ${highlight}, inset 2px 2px 8px -1px ${shadow}`,
    '--bellframe-elevation-key': `3px 3px 7px ${shadow}, -3px -3px 7px ${highlight}`,
    '--bellframe-elevation-pressed': `inset 2px 2px 4px ${shadow}, inset -2px -2px 4px ${highlight}`,
    '--bellframe-elevation-raised': `8px 8px 18px -6px ${shadow}, -7px -7px 16px -5px ${highlight}`,
    ...(appearance.glass ? glassStyle(tokens, dark) : {}),
    colorScheme: dark ? 'dark' : 'light',
    ...(fullBackgroundImage
      ? { '--bellframe-background-image': `url(${fullBackgroundImage})` }
      : appearance.backgroundImagePreview
        ? { '--bellframe-background-image': `url(${appearance.backgroundImagePreview})` }
        : {}),
  } as CSSProperties;
}
