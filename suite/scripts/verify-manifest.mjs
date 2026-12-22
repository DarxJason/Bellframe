import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist', 'extension');
const errors = [];
const expectedApiHost = 'https://api.example.org/functions/v1/*';
const popupStartupBudgetBytes = 32 * 1024;

const fail = (message) => errors.push(message);

async function exists(target) {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
}

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const target = path.join(directory, entry.name);
      return entry.isDirectory() ? walk(target) : [target];
    }),
  );
  return nested.flat();
}

async function collectStaticModuleGraph(entries) {
  const pending = [...entries];
  const visited = new Set();
  const distPrefix = `${path.resolve(dist)}${path.sep}`;

  while (pending.length > 0) {
    const modulePath = path.resolve(pending.pop());
    if (visited.has(modulePath)) continue;
    if (!modulePath.startsWith(distPrefix)) {
      fail(`Popup startup import escapes the extension package: ${modulePath}`);
      continue;
    }
    if (!(await exists(modulePath))) {
      fail(`Popup startup module is missing: ${path.relative(dist, modulePath)}`);
      continue;
    }

    visited.add(modulePath);
    const source = await readFile(modulePath, 'utf8');
    const staticImports = [...source.matchAll(/\b(?:from|import)\s*["'](\.[^"']+\.js)["']/gu)];
    for (const match of staticImports) {
      pending.push(path.resolve(path.dirname(modulePath), match[1]));
    }
  }

  return visited;
}

if (!(await exists(dist))) {
  console.error('Extension build is missing. Run `pnpm build:extension` first.');
  process.exit(1);
}

const manifestPath = path.join(dist, 'manifest.json');
if (!(await exists(manifestPath))) {
  fail('dist/extension/manifest.json is missing.');
} else {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const allowedPermissions = new Set(['storage', 'alarms', 'sidePanel', 'identity']);
  const actualPermissions = manifest.permissions ?? [];

  if (manifest.manifest_version !== 3) fail('manifest_version must be 3.');
  if (manifest.name !== 'Bellframe Extension')
    fail('Extension display name must be Bellframe Extension.');
  if (manifest.background?.type !== 'module') fail('Background worker must be an ES module.');
  if (actualPermissions.includes('identity.email'))
    fail('identity.email is intentionally not allowed.');
  if (!actualPermissions.includes('identity'))
    fail('identity is required for the Bellframe OAuth handoff.');
  for (const permission of actualPermissions) {
    if (!allowedPermissions.has(permission)) fail(`Unexpected permission: ${permission}`);
  }
  if (!actualPermissions.includes('sidePanel')) fail('Side panel permission is required.');
  if (manifest.side_panel?.default_path !== 'sidepanel.html') {
    fail('Side panel must use the responsive popup side-panel entry.');
  }

  const hostPermissions = manifest.host_permissions ?? [];
  if (hostPermissions.length !== 2)
    fail('Exactly the API and Lightning host permissions are required.');
  if (hostPermissions[0] !== expectedApiHost) {
    fail(`API host permission must be exactly ${expectedApiHost}`);
  }
  if (hostPermissions[1] !== 'https://cdn-oas.api.earthnetworks.com/*') {
    fail('Lightning host permission must be exactly https://cdn-oas.api.earthnetworks.com/*');
  }
  for (const permission of hostPermissions) {
    if (permission === '<all_urls>' || permission.includes('*://*')) {
      fail(`Broad host permission is forbidden: ${permission}`);
    }
    if (!permission.startsWith('https://')) fail(`Host permission must use HTTPS: ${permission}`);
  }

  if (manifest.externally_connectable) {
    fail('externally_connectable is not used; OAuth callbacks stay inside chrome.identity.');
  }

  // Only the website's install check may see the extension, and only one icon.
  if (
    JSON.stringify(manifest.web_accessible_resources ?? []) !==
    JSON.stringify([
      {
        resources: ['icons/icon16.png'],
        matches: ['https://www.example.org/*', 'https://example.org/*'],
      },
    ])
  ) {
    fail('web_accessible_resources must expose only icons/icon16.png to example.org.');
  }

  const referencedFiles = [
    manifest.action?.default_popup,
    manifest.side_panel?.default_path,
    manifest.background?.service_worker,
    ...Object.values(manifest.icons ?? {}),
    ...Object.values(manifest.action?.default_icon ?? {}),
  ].filter(Boolean);

  for (const relative of new Set(referencedFiles)) {
    const filePath = relative.split(/[?#]/u, 1)[0];
    if (!(await exists(path.join(dist, filePath)))) fail(`Manifest file is missing: ${relative}`);
  }

  const extensionCsp = manifest.content_security_policy?.extension_pages ?? '';
  if (extensionCsp !== "script-src 'self'; object-src 'self'") {
    fail('Extension CSP must be exactly the default self-only policy (no frames).');
  }
  if (/unsafe-eval|unsafe-inline/i.test(extensionCsp)) {
    fail('Extension CSP must not permit unsafe-eval or unsafe-inline.');
  }
}

const files = await walk(dist);
let totalBytes = 0;
for (const file of files) {
  const info = await stat(file);
  totalBytes += info.size;
  if (file.endsWith('.map')) fail(`Production source map is present: ${path.relative(dist, file)}`);
  if (!file.endsWith('.js')) continue;
  const source = await readFile(file, 'utf8');
  if (/\beval\s*\(|\bnew\s+Function\s*\(|importScripts\s*\(\s*['"]https?:/u.test(source)) {
    fail(`Potential remote/dynamic executable code in ${path.relative(dist, file)}`);
  }
}

const popupPath = path.join(dist, 'popup.html');
let popupStartupBytes = 0;
if (await exists(popupPath)) {
  const popupHtml = await readFile(popupPath, 'utf8');
  if (/<link\b[^>]*\brel=['"]modulepreload['"][^>]*>/iu.test(popupHtml)) {
    fail('Popup HTML must not preload modules; these hints trigger Chrome cross-world warnings.');
  }

  const popupEntryAssets = new Set(
    [...popupHtml.matchAll(/<script\b[^>]*\bsrc="\/(assets\/[^"]+\.js)"/gu)].map((match) =>
      path.join(dist, match[1]),
    ),
  );
  if (popupEntryAssets.size === 0) {
    fail('Popup HTML does not reference a JavaScript entry module.');
  }

  for (const entryPath of popupEntryAssets) {
    if (!(await exists(entryPath))) continue;
    const source = await readFile(entryPath, 'utf8');
    const dependencyMaps = [...source.matchAll(/m\.f\|\|\(m\.f=(\[[^\]]*\])\)/gu)];
    for (const match of dependencyMaps) {
      let dependencies;
      try {
        dependencies = JSON.parse(match[1]);
      } catch {
        fail(`Popup runtime preload map cannot be verified: ${path.relative(dist, entryPath)}`);
        continue;
      }

      const scripts = dependencies.filter(
        (dependency) => typeof dependency === 'string' && /\.m?js(?:$|\?)/u.test(dependency),
      );
      if (scripts.length > 0) {
        fail(`Popup must not preload JavaScript at runtime: ${scripts.join(', ')}`);
      }
    }
  }

  const popupStartupModules = await collectStaticModuleGraph(popupEntryAssets);
  for (const modulePath of popupStartupModules) {
    popupStartupBytes += (await stat(modulePath)).size;
  }
  if (popupStartupBytes > popupStartupBudgetBytes) {
    fail(
      `Popup startup JavaScript exceeds 32 KiB (${popupStartupBytes} bytes before compression).`,
    );
  }
}

const serviceWorker = path.join(dist, 'assets', 'background.js');
if (await exists(serviceWorker)) {
  const bytes = (await stat(serviceWorker)).size;
  if (bytes > 100 * 1024) fail(`Service worker exceeds 100 KiB (${bytes} bytes).`);

  const workerModules = await collectStaticModuleGraph([serviceWorker]);
  for (const modulePath of workerModules) {
    const source = await readFile(modulePath, 'utf8');
    const relativePath = path.relative(dist, modulePath);
    if (/\bimport\s*\(/u.test(source)) {
      fail(`Service worker graph contains unsupported dynamic import(): ${relativePath}`);
    }
    if (/vite:preloadError|preload-helper-/u.test(source)) {
      fail(`Service worker graph contains Vite's DOM preload helper: ${relativePath}`);
    }
  }
}
if (totalBytes > 4300 * 1024) fail(`Extension exceeds 4300 KiB unpacked (${totalBytes} bytes).`);

if (errors.length > 0) {
  console.error(errors.map((error) => `- ${error}`).join('\n'));
  process.exit(1);
}

console.log(
  `Manifest and extension package verified (${totalBytes} bytes unpacked, ${popupStartupBytes} startup JS bytes).`,
);
