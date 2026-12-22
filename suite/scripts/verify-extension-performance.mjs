import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, relative, resolve } from 'node:path';

const root = resolve('dist/extension');
const MAX_PACKAGE_BYTES = 4_400_000;
const FORBIDDEN_INSTANT_CHUNKS = [
  'main-',
  'oauth-',
  'schedule-sync-',
  'ScheduleDayList-',
  'WidgetsTab-',
  'TimeWidgets-',
  'PersonalizationTab-',
  'SettingsDrawer-',
  'GradeCalculator-',
  'UnitConverter-',
  'FocusTimer-',
  'Tour-',
];

async function filesBelow(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? filesBelow(path) : [path];
    }),
  );
  return nested.flat();
}

const files = await filesBelow(root);
const sizes = await Promise.all(files.map(async (path) => (await stat(path)).size));
const totalBytes = sizes.reduce((total, size) => total + size, 0);
if (totalBytes >= MAX_PACKAGE_BYTES) {
  throw new Error(`Packaged extension is ${totalBytes} bytes; limit is ${MAX_PACKAGE_BYTES}.`);
}

const relativeFiles = files.map((path) => relative(root, path).replaceAll('\\', '/'));
const gifs = relativeFiles.filter((path) => extname(path).toLowerCase() === '.gif');
if (gifs.length) throw new Error(`Legacy GIF assets are packaged: ${gifs.join(', ')}`);
if (!relativeFiles.includes('fonts/inter-latin.woff2')) {
  throw new Error('The self-hosted Inter WOFF2 asset is missing.');
}
if (!relativeFiles.includes('fonts/OFL-Inter.txt')) {
  throw new Error('The Inter license is missing from the package.');
}
if (relativeFiles.some((path) => /^fonts\/inter.*\.woff$/i.test(path))) {
  throw new Error('A non-WOFF2 Inter fallback was packaged.');
}
for (const name of ['schedule', 'widgets', 'personalization', 'settings']) {
  if (
    !relativeFiles.some(
      (path) => path.includes(`_virtual_bellframe-${name}-`) && path.endsWith('.css'),
    )
  ) {
    throw new Error(`The lazy ${name} stylesheet is missing.`);
  }
}

const popupHtml = await readFile(join(root, 'popup.html'), 'utf8');
const entryMatch = popupHtml.match(/<script[^>]+src="([^"]+)"/i);
if (!entryMatch?.[1]) throw new Error('Popup module entry was not found.');

const visited = new Set();
async function visitStaticGraph(path) {
  const normalized = resolve(path);
  if (visited.has(normalized)) return;
  visited.add(normalized);
  const source = await readFile(normalized, 'utf8');
  const imports = source.matchAll(/\bimport(?:\s*\{[^}]*\}\s*from\s*)?["']([^"']+)["']/g);
  for (const match of imports) {
    const specifier = match[1];
    if (!specifier?.startsWith('.')) continue;
    await visitStaticGraph(resolve(dirname(normalized), specifier));
  }
}

await visitStaticGraph(resolve(root, entryMatch[1].replace(/^\//, '')));
const instantFiles = [...visited].map((path) => relative(root, path).replaceAll('\\', '/'));
const forbiddenChunk = instantFiles.find((path) =>
  FORBIDDEN_INSTANT_CHUNKS.some((name) => path.includes(name)),
);
if (forbiddenChunk)
  throw new Error(`Instant-start graph contains deferred chunk: ${forbiddenChunk}`);

const instantSource = await Promise.all([...visited].map((path) => readFile(path, 'utf8'))).then(
  (sources) => sources.join('\n'),
);
if (/fonts\.(?:googleapis|gstatic)\.com/i.test(instantSource + popupHtml)) {
  throw new Error('Instant startup contains a remote font reference.');
}
if (/\b(?:react|zod)\b/i.test(instantSource)) {
  throw new Error('Instant-start graph contains React or Zod.');
}
if (/oas\.earthnetworks\.com/i.test(instantSource + popupHtml)) {
  throw new Error('Instant-start graph contains the deferred Lightning iframe URL.');
}

const instantModelSource = await readFile(
  resolve('apps/extension/src/popup/instant-model.ts'),
  'utf8',
);
if (/from\s+['"]@bellframe\/core['"]/.test(instantModelSource)) {
  throw new Error('Instant model imports the @bellframe/core barrel.');
}

console.log(
  `Extension performance guardrails passed (${totalBytes} bytes, ${instantFiles.length} instant chunks).`,
);
