import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

describe('popup instant html shell', () => {
  it('ships a static shell and loads the instant entry before React', () => {
    const html = readFileSync(resolve(process.cwd(), 'popup.html'), 'utf8');
    const css = readFileSync(resolve(process.cwd(), 'src/popup/styles.css'), 'utf8');
    const instant = readFileSync(resolve(process.cwd(), 'src/popup/instant.ts'), 'utf8');
    const instantModel = readFileSync(resolve(process.cwd(), 'src/popup/instant-model.ts'), 'utf8');

    expect(html).toContain('id="bellframe-instant-root"');
    expect(html).toContain('id="bellframe-instant-timer"');
    expect(html).toContain('class="bellframe-instant__loading"');
    expect(html).toContain('aria-label="Loading Bellframe"');
    expect(html).toContain('aria-label="Bellframe">Bell<span>frame</span>');
    expect(html).not.toContain('Time<span>PS</span>');
    expect(html).toContain('data-visual-style="neo"');
    expect(html).toContain('data-theme="light"');
    expect(html).toContain('class="bellframe-instant__launch-progress"');
    expect(html).toContain('src="/icons/icon32.png"');
    expect(html).toContain("font-family: 'Inter'");
    expect(html).toContain("url('/fonts/inter-latin.woff2')");
    expect(html).not.toContain('Instrument Sans');
    expect(html).not.toContain('fonts.googleapis.com');
    expect(html).not.toContain('fonts.gstatic.com');
    expect(html).not.toContain("[data-visual-style='neo'][data-theme='dark']");
    expect(html).not.toContain("[data-visual-style='glass']");
    expect(html).not.toContain('id="container-glass"');
    expect(html).not.toContain('id="btn-glass"');
    expect(html).toContain('@keyframes bellframe-instant-loader');
    expect(html).not.toContain('@keyframes bellframe-instant-scale');
    expect(html).toContain(".bellframe-instant[data-reduced-motion='true'] *");
    expect(html).toContain('width: 800px');
    expect(css).toContain('width: 800px');
    expect(css).toContain('animation: panel-enter-forward var(--bellframe-motion-panel)');
    expect(css).toContain('animation: panel-enter-backward var(--bellframe-motion-panel)');
    expect(css).toContain('animation: schedule-enter-next var(--bellframe-motion-panel)');
    expect(css).toContain('animation: schedule-enter-previous var(--bellframe-motion-panel)');
    expect(css).not.toContain('animation-delay:');
    expect(css).not.toContain('transition: all');
    expect(css).toContain("font-family: 'Inter'");
    expect(css).toContain('/fonts/inter-latin.woff2');
    expect(css).toContain('font-display: swap');
    expect(css).not.toContain('fonts.googleapis.com');
    expect(css).not.toContain('fonts.gstatic.com');
    expect(html).not.toContain('width: min(800px, 100vw)');
    expect(css).not.toContain('width: min(800px, 100vw)');
    expect(html).toContain('src="/src/popup/instant.ts"');
    expect(html).not.toContain('src="/src/popup/main.tsx"');
    expect(html.indexOf('id="root"')).toBeLessThan(html.indexOf('src="/src/popup/instant.ts"'));
    expect(instant).toContain('const record = await loadTrustedStartup()');
    expect(instant).toContain("const mainPromise = import('./main')");
    expect(instant.indexOf("const mainPromise = import('./main')")).toBeLessThan(
      instant.indexOf('const record = await loadTrustedStartup()'),
    );
    expect(instant).not.toContain('await afterPaint()');
    expect(instant).not.toContain('AUTH_MOCK_ENABLED ? await loadTrustedStartup()');
    expect(instantModel).not.toContain('GLASS_TRANSPARENCY');
    expect(instantModel).not.toContain("from '@bellframe/core';");
  });
});
