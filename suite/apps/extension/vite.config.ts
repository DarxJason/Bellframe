import { readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

type Manifest = {
  host_permissions?: string[];
  [key: string]: unknown;
};

const PRODUCTION_API_BASE_URL = 'https://api.example.org/functions/v1';
const PRODUCTION_API_HOST = `${PRODUCTION_API_BASE_URL}/*`;
const LIGHTNING_HOST = 'https://cdn-oas.api.earthnetworks.com/*';

const lazyStyleNames = ['schedule', 'widgets', 'personalization', 'settings'] as const;
type LazyStyleName = (typeof lazyStyleNames)[number];

function splitTaggedCss(source: string, label: string) {
  const lazy = Object.fromEntries(lazyStyleNames.map((name) => [name, [] as string[]])) as Record<
    LazyStyleName,
    string[]
  >;
  const pattern =
    /\/\* @bellframe-lazy:(schedule|widgets|personalization|settings):start \*\/([\s\S]*?)\/\* @bellframe-lazy:\1:end \*\//g;
  const critical = source.replace(pattern, (_match, name: LazyStyleName, css: string) => {
    lazy[name].push(css.trim());
    return '';
  });
  if (critical.includes('@bellframe-lazy:')) {
    throw new Error(`Unpaired lazy CSS marker in ${label}.`);
  }
  return { critical, lazy };
}

function bellframePopupStyles(): Plugin {
  const popupPath = fileURLToPath(new URL('./src/popup/styles.css', import.meta.url));
  const uiPath = fileURLToPath(new URL('../../packages/ui/src/styles.css', import.meta.url));
  // Re-read on every call so dev-server edits show up without a restart.
  const popup = () => splitTaggedCss(readFileSync(popupPath, 'utf8'), popupPath);
  const ui = () => splitTaggedCss(readFileSync(uiPath, 'utf8'), uiPath);
  const virtualPrefix = '\0virtual:bellframe-';

  return {
    name: 'bellframe-popup-styles',
    enforce: 'pre',
    resolveId(source) {
      return source.startsWith('virtual:bellframe-') && source.endsWith('.css')
        ? `\0${source}`
        : null;
    },
    load(id) {
      if (!id.startsWith(virtualPrefix) || !id.endsWith('.css')) return null;
      const name = id.slice(virtualPrefix.length, -'.css'.length) as LazyStyleName;
      if (!lazyStyleNames.includes(name)) return null;
      this.addWatchFile(popupPath);
      this.addWatchFile(uiPath);
      return [...ui().lazy[name], ...popup().lazy[name]].filter(Boolean).join('\n\n');
    },
    transform(_code, id) {
      const normalized = id.replaceAll('\\', '/');
      if (normalized === popupPath.replaceAll('\\', '/')) return popup().critical;
      if (normalized === uiPath.replaceAll('\\', '/')) return ui().critical;
      return null;
    },
  };
}

function hostPermissionFor(apiBaseUrl: string | undefined): string | null {
  if (!apiBaseUrl || apiBaseUrl.startsWith('<')) return null;

  try {
    const url = new URL(apiBaseUrl);
    if (url.protocol !== 'https:') return null;

    const path = url.pathname.replace(/\/+$/, '');
    return `${url.origin}${path || ''}/*`;
  } catch {
    return null;
  }
}

function bellframeManifest(apiBaseUrl: string | undefined): Plugin {
  return {
    name: 'bellframe-manifest',
    apply: 'build',
    async closeBundle() {
      const sourcePath = fileURLToPath(new URL('../../manifest.json', import.meta.url));
      const outputPath = fileURLToPath(
        new URL('../../dist/extension/manifest.json', import.meta.url),
      );
      const source = JSON.parse(await readFile(sourcePath, 'utf8')) as Manifest;
      const configuredHost = hostPermissionFor(apiBaseUrl);

      source.host_permissions = [configuredHost ?? PRODUCTION_API_HOST, LIGHTNING_HOST];
      delete source.externally_connectable;
      await writeFile(outputPath, `${JSON.stringify(source, null, 2)}\n`, 'utf8');
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const demo = mode === 'demo' && command === 'serve';
  if (mode === 'demo' && !demo) throw new Error('Demo mode is development-only.');
  const env: Record<string, string> = demo
    ? {}
    : loadEnv(mode, fileURLToPath(new URL('../..', import.meta.url)), 'VITE_');
  if (command === 'build' && env.VITE_ENABLE_AUTH_MOCK?.toLowerCase() === 'true') {
    throw new Error('Mock authentication is only available in development.');
  }
  if (mode === 'production') {
    const apiBaseUrl = env.VITE_API_BASE_URL?.replace(/\/$/, '');
    if (apiBaseUrl !== PRODUCTION_API_BASE_URL) {
      throw new Error(`VITE_API_BASE_URL must be ${PRODUCTION_API_BASE_URL} for production.`);
    }
  }

  return {
    // A local demo must ignore any operator settings, including inherited VITE_* values.
    envDir: demo ? false : fileURLToPath(new URL('../..', import.meta.url)),
    envPrefix: demo ? [] : 'VITE_',
    define: demo ? { 'import.meta.env.VITE_ENABLE_AUTH_MOCK': JSON.stringify('true') } : {},
    plugins: [bellframePopupStyles(), react(), bellframeManifest(env.VITE_API_BASE_URL)],
    resolve: {
      dedupe: ['react', 'react-dom'],
    },
    publicDir: 'public',
    build: {
      outDir: '../../dist/extension',
      emptyOutDir: true,
      sourcemap: false,
      target: 'chrome120',
      // Chrome extension popups treat modulepreload hints as cross-world resource mismatches.
      modulePreload: false,
      rollupOptions: {
        input: {
          popup: fileURLToPath(new URL('./popup.html', import.meta.url)),
          sidepanel: fileURLToPath(new URL('./sidepanel.html', import.meta.url)),
          welcome: fileURLToPath(new URL('./welcome.html', import.meta.url)),
          background: fileURLToPath(new URL('./src/background/index.ts', import.meta.url)),
        },
        output: {
          entryFileNames: (chunk) =>
            chunk.name === 'background' ? 'assets/background.js' : 'assets/[name]-[hash].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash][extname]',
        },
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./vitest.setup.ts'],
      clearMocks: true,
      coverage: {
        provider: 'v8',
        reporter: ['text', 'html'],
      },
    },
  };
});

export { hostPermissionFor };
