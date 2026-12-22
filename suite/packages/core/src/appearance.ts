export type RgbColor = { red: number; green: number; blue: number };

export type AdaptiveAppearanceTokens = {
  background: string;
  surface: string;
  surfaceStrong: string;
  primaryText: string;
  secondaryText: string;
  border: string;
  accent: string;
  accentStrong: string;
  backdrop: string;
};

const HEX_COLOR = /^#([0-9a-f]{6})$/i;

export function parseHexColor(value: string): RgbColor | null {
  const matched = HEX_COLOR.exec(value.trim());
  if (!matched?.[1]) return null;
  return {
    red: Number.parseInt(matched[1].slice(0, 2), 16),
    green: Number.parseInt(matched[1].slice(2, 4), 16),
    blue: Number.parseInt(matched[1].slice(4, 6), 16),
  };
}

function toHexChannel(value: number): string {
  return Math.round(Math.min(255, Math.max(0, value)))
    .toString(16)
    .padStart(2, '0');
}

export function rgbToHex(color: RgbColor): string {
  return `#${toHexChannel(color.red)}${toHexChannel(color.green)}${toHexChannel(color.blue)}`.toUpperCase();
}

export function mixHexColors(
  foreground: string,
  background: string,
  foregroundWeight: number,
): string {
  const first = parseHexColor(foreground);
  const second = parseHexColor(background);
  if (!first || !second) return '#000000';
  const weight = Math.min(1, Math.max(0, foregroundWeight));
  return rgbToHex({
    red: first.red * weight + second.red * (1 - weight),
    green: first.green * weight + second.green * (1 - weight),
    blue: first.blue * weight + second.blue * (1 - weight),
  });
}

function linearChannel(value: number): number {
  const normalized = value / 255;
  return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(value: string): number | null {
  const color = parseHexColor(value);
  if (!color) return null;
  return (
    0.2126 * linearChannel(color.red) +
    0.7152 * linearChannel(color.green) +
    0.0722 * linearChannel(color.blue)
  );
}

export function contrastRatio(left: string, right: string): number {
  const leftLuminance = relativeLuminance(left);
  const rightLuminance = relativeLuminance(right);
  if (leftLuminance === null || rightLuminance === null) return 1;
  const lighter = Math.max(leftLuminance, rightLuminance);
  const darker = Math.min(leftLuminance, rightLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Nudges `color` toward black or white (whichever reads better on `background`)
 * until it reaches `minimum` contrast, keeping its hue when it already passes.
 */
export function ensureContrast(color: string, background: string, minimum: number): string {
  if (!parseHexColor(color) || !parseHexColor(background)) return color;
  if (contrastRatio(color, background) >= minimum) return color;
  const target =
    contrastRatio('#000000', background) >= contrastRatio('#FFFFFF', background)
      ? '#000000'
      : '#FFFFFF';
  for (let weight = 0.05; weight < 1; weight += 0.05) {
    const adjusted = mixHexColors(target, color, weight);
    if (contrastRatio(adjusted, background) >= minimum) return adjusted;
  }
  return target;
}

function readableAgainst(background: string): '#F8FBFF' | '#071A39' {
  return contrastRatio('#F8FBFF', background) >= contrastRatio('#071A39', background)
    ? '#F8FBFF'
    : '#071A39';
}

function readableAccent(accent: string, background: string, text: string): string {
  const parsed = parseHexColor(accent) ? accent.toUpperCase() : '#1976D2';
  if (contrastRatio(parsed, background) >= 3) return parsed;
  const target = text === '#F8FBFF' ? '#FFFFFF' : '#071A39';
  for (const weight of [0.25, 0.4, 0.55, 0.7]) {
    const adjusted = mixHexColors(target, parsed, weight);
    if (contrastRatio(adjusted, background) >= 3) return adjusted;
  }
  return target;
}

/** Produces readable fallback tokens for custom colors and image-derived tints. */
export function deriveAdaptiveAppearance(
  backgroundValue: string,
  accentValue: string,
): AdaptiveAppearanceTokens {
  const background = parseHexColor(backgroundValue) ? backgroundValue.toUpperCase() : '#F6F8FC';
  const primaryText = readableAgainst(background);
  const isDark = primaryText === '#F8FBFF';
  const surface = mixHexColors('#FFFFFF', background, isDark ? 0.12 : 0.72);
  const surfaceStrong = mixHexColors('#FFFFFF', background, isDark ? 0.2 : 0.9);
  const secondaryText = mixHexColors(primaryText, background, isDark ? 0.72 : 0.68);
  const border = mixHexColors(primaryText, background, isDark ? 0.24 : 0.16);
  const accent = readableAccent(accentValue, surface, primaryText);
  const accentStrong = readableAccent(accent, background, primaryText);
  const backdrop = mixHexColors(isDark ? '#020A14' : '#FFFFFF', background, isDark ? 0.42 : 0.32);

  return {
    background,
    surface,
    surfaceStrong,
    primaryText,
    secondaryText,
    border,
    accent,
    accentStrong,
    backdrop,
  };
}
