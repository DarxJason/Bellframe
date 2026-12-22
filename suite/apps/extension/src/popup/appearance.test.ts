import { DEFAULT_USER_SETTINGS, contrastRatio } from '@bellframe/core';
import { describe, expect, it } from 'vitest';

import { createPopupAppearance, popupAppearanceStyle } from './appearance';

const CUSTOM_BACKGROUND = {
  version: 1 as const,
  mimeType: 'image/webp' as const,
  dataUrl: 'data:image/webp;base64,custom',
  previewDataUrl: 'data:image/webp;base64,preview',
  storedBytes: 6,
  width: 100,
  height: 100,
  fallbackColor: '#000000',
  updatedAtMs: 1,
};

describe('popup appearance styles', () => {
  it('uses the supplied Neumorphism reference tokens by default', () => {
    const appearance = createPopupAppearance(DEFAULT_USER_SETTINGS, []);

    expect(appearance.tokens).toMatchObject({
      background: '#EBECF0',
      primaryText: '#4A5367',
      accent: '#1976D2',
    });
    expect(
      contrastRatio(appearance.tokens.primaryText, appearance.tokens.background),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(appearance.tokens.secondaryText, appearance.tokens.background),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(appearance.tokens.accentStrong, appearance.tokens.background),
    ).toBeGreaterThanOrEqual(3);
  });

  it('keeps every Neo preset readable', () => {
    for (const theme of ['light', 'dark', 'system', 'nord', 'dracula', 'solarized-dark']) {
      const { tokens } = createPopupAppearance(
        { ...DEFAULT_USER_SETTINGS, visualStyle: 'neo', theme },
        [],
        null,
        true,
      );
      expect(contrastRatio(tokens.primaryText, tokens.background), theme).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(contrastRatio(tokens.secondaryText, tokens.background), theme).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it('keeps the original Basic palette available', () => {
    const appearance = createPopupAppearance(
      { ...DEFAULT_USER_SETTINGS, visualStyle: 'basic', theme: 'light' },
      [],
    );

    expect(appearance.tokens.background).toBe('#F6F8FC');
    expect(appearance.tokens.primaryText).toBe('#071A39');
  });

  it('uses editable school preset palettes for saved selections and System', () => {
    const nord = {
      id: '10000000-0000-4000-8000-000000000005',
      presetKey: 'nord' as const,
      name: 'School Nord',
      tokens: {
        accent: '#123456',
        background: '#101010',
        surface: '#202020',
        primaryText: '#FFFFFF',
        secondaryText: '#DDDDDD',
        border: '#404040',
        success: '#008000',
        warning: '#AA6600',
        error: '#CC0000',
      },
      isEnabled: true,
      sortOrder: 0,
    };
    const appearance = createPopupAppearance(
      { ...DEFAULT_USER_SETTINGS, visualStyle: 'neo', theme: 'nord' },
      [nord],
    );
    const systemDark = createPopupAppearance(
      { ...DEFAULT_USER_SETTINGS, visualStyle: 'neo', theme: 'system' },
      [{ ...nord, presetKey: 'dark', tokens: { ...nord.tokens, background: '#121212' } }],
      null,
      true,
    );
    expect(appearance.tokens.background).toBe('#101010');
    expect(systemDark.tokens.background).toBe('#121212');
  });

  it.each([
    ['nord', '#2E3440', '#88C0D0'],
    ['dracula', '#282A36', '#BD93F9'],
    ['solarized-dark', '#002B36', '#2AA198'],
  ])('renders the featured %s color scheme', (theme, background, accent) => {
    const appearance = createPopupAppearance(
      { ...DEFAULT_USER_SETTINGS, visualStyle: 'neo', theme },
      [],
    );

    expect(appearance.tokens.background).toBe(background);
    expect(appearance.tokens.accent).toBe(accent);
    expect(
      contrastRatio(appearance.tokens.primaryText, appearance.tokens.background),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('applies dark and system-dark schemes to Neumorphism', () => {
    const dark = createPopupAppearance(
      { ...DEFAULT_USER_SETTINGS, visualStyle: 'neo', theme: 'dark' },
      [],
      null,
      true,
    );
    const systemDark = createPopupAppearance(
      { ...DEFAULT_USER_SETTINGS, visualStyle: 'neo', theme: 'system' },
      [],
      null,
      true,
    );

    expect(dark.tokens.background).toBe('#07101D');
    expect(systemDark.tokens.background).toBe('#07101D');
    expect(dark.tokens.primaryText).toBe('#F8FBFF');
  });

  it('uses the selected Neo scheme while isolating custom colors and backgrounds', () => {
    const appearance = createPopupAppearance(
      {
        ...DEFAULT_USER_SETTINGS,
        visualStyle: 'neo',
        theme: 'dark',
        accentColor: '#FF2D55',
        backgroundColor: '#000000',
        backgroundImageEnabled: true,
      },
      [],
      CUSTOM_BACKGROUND,
      true,
    );

    expect(appearance.tokens).toMatchObject({
      background: '#07101D',
      primaryText: '#F8FBFF',
      accent: '#4B9CFF',
    });
    expect(appearance).not.toHaveProperty('backgroundImagePreview');
    expect(appearance).not.toHaveProperty('backgroundImageUrl');
  });

  it('applies published themes to Neumorphism', () => {
    const appearance = createPopupAppearance({ ...DEFAULT_USER_SETTINGS, theme: 'ultradark' }, [
      {
        id: 'ultradark',
        name: 'Ultra Dark',
        tokens: {
          accent: '#00E5FF',
          background: '#010205',
          surface: '#090B10',
          primaryText: '#FFFFFF',
          secondaryText: '#B8C0CC',
          border: '#242936',
          success: '#3DDC97',
          warning: '#FFD166',
          error: '#FF5D73',
        },
        isEnabled: true,
        sortOrder: 0,
      },
    ]);

    expect(appearance.tokens).toMatchObject({
      background: '#010205',
      surface: '#090B10',
      accent: '#00E5FF',
      primaryText: '#FFFFFF',
    });
  });

  it('preserves all authored school preset tokens in both styles until personal backgrounds change', () => {
    const theme = {
      id: '10000000-0000-4000-8000-000000000006',
      presetKey: 'nord' as const,
      name: 'School Nord',
      tokens: {
        accent: '#123456',
        background: '#202830',
        surface: '#303840',
        primaryText: '#F0F0F0',
        secondaryText: '#CCCCCC',
        border: '#606870',
        success: '#20A060',
        warning: '#D0A020',
        error: '#D04040',
      },
      isEnabled: true,
      sortOrder: 0,
    };
    const authored = {
      background: '#202830',
      surface: '#303840',
      primaryText: '#F0F0F0',
      secondaryText: '#CCCCCC',
      border: '#606870',
      accent: '#123456',
      success: '#20A060',
      warning: '#D0A020',
      error: '#D04040',
    };
    // Cards only has Light and Dark, so its school palette is the one keyed to the chosen preset.
    for (const [visualStyle, schoolTheme, selected] of [
      ['neo', theme, theme.id],
      ['basic', { ...theme, presetKey: 'dark' as const }, 'dark'],
    ] as const) {
      const appearance = createPopupAppearance(
        { ...DEFAULT_USER_SETTINGS, visualStyle, theme: selected },
        [schoolTheme],
      );
      expect(appearance.tokens).toMatchObject(authored);
    }

    const personalAccent = createPopupAppearance(
      { ...DEFAULT_USER_SETTINGS, visualStyle: 'neo', theme: theme.id, accentColor: '#FF2D55' },
      [theme],
    );
    expect(personalAccent.tokens).toMatchObject(authored);

    const cardsPersonal = createPopupAppearance(
      {
        ...DEFAULT_USER_SETTINGS,
        visualStyle: 'basic',
        theme: 'dark',
        accentColor: '#FF2D55',
        backgroundColor: '#F4F6F8',
      },
      [{ ...theme, presetKey: 'dark' as const }],
    );
    expect(cardsPersonal.tokens).toMatchObject(authored);
  });

  it('limits Cards to Light and Dark and ignores personal colors', () => {
    const light = createPopupAppearance(
      { ...DEFAULT_USER_SETTINGS, visualStyle: 'basic', theme: 'light' },
      [],
    );
    const stale = createPopupAppearance(
      {
        ...DEFAULT_USER_SETTINGS,
        visualStyle: 'basic',
        theme: 'dracula',
        accentColor: '#FF2D55',
        backgroundColor: '#000000',
      },
      [],
    );
    const dark = createPopupAppearance(
      { ...DEFAULT_USER_SETTINGS, visualStyle: 'basic', theme: 'dark' },
      [],
    );

    expect(stale.tokens).toEqual(light.tokens);
    expect(dark.tokens.background).not.toBe(light.tokens.background);
  });

  it('exposes appearance variables without leaking background image data', () => {
    const style = popupAppearanceStyle(createPopupAppearance(DEFAULT_USER_SETTINGS, []));

    expect(style).toMatchObject({
      '--bellframe-bg': '#EBECF0',
      '--bellframe-text': '#4A5367',
      '--bellframe-accent': '#1976D2',
    });
    expect(style).not.toHaveProperty('--bellframe-background-image');
  });

  it('gives Cards translucent surfaces and brighter secondary text, and leaves Neo solid', () => {
    const appearance = createPopupAppearance(
      { ...DEFAULT_USER_SETTINGS, visualStyle: 'basic', theme: 'dark' },
      [],
    );
    const cards = popupAppearanceStyle(appearance) as Record<string, string>;
    const neo = popupAppearanceStyle(
      createPopupAppearance({ ...DEFAULT_USER_SETTINGS, visualStyle: 'neo', theme: 'dark' }, []),
    ) as Record<string, string>;

    expect(cards['--cards-solid']).toBe(appearance.tokens.surface);
    expect(cards['--bellframe-surface']).toContain('transparent');
    expect(cards['--bellframe-text-muted']).not.toBe(appearance.tokens.secondaryText);
    expect(neo['--bellframe-surface']).not.toContain('transparent');
    expect(neo).not.toHaveProperty('--cards-solid');
  });

  it('uses custom backgrounds with the Cards theme', () => {
    const appearance = createPopupAppearance(
      {
        ...DEFAULT_USER_SETTINGS,
        visualStyle: 'basic',
        theme: 'dark',
        backgroundImageEnabled: true,
      },
      [],
      CUSTOM_BACKGROUND,
      true,
    );
    const style = popupAppearanceStyle(appearance, 'data:image/webp;base64,full-custom');

    expect(appearance).toMatchObject({
      backgroundImagePreview: 'data:image/webp;base64,preview',
      backgroundImageColor: '#000000',
    });
    expect(style).toMatchObject({
      '--bellframe-background-image': 'url(data:image/webp;base64,full-custom)',
    });
    expect(
      contrastRatio(appearance.tokens.primaryText, appearance.tokens.surface),
    ).toBeGreaterThanOrEqual(4.5);
  });
});
