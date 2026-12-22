type StorageAreaName = 'local' | 'sync' | 'session';

const fallbackStorage: Record<StorageAreaName, Map<string, unknown>> = {
  local: new Map(),
  sync: new Map(),
  session: new Map(),
};

function getChromeStorage(area: StorageAreaName): chrome.storage.StorageArea | null {
  return globalThis.chrome?.storage?.[area] ?? null;
}

export async function getStoredValue<T>(
  area: StorageAreaName,
  key: string,
): Promise<T | undefined> {
  const chromeArea = getChromeStorage(area);
  if (!chromeArea || typeof chromeArea.get !== 'function') {
    return fallbackStorage[area].get(key) as T | undefined;
  }

  const values = await chromeArea.get(key);
  return values[key] as T | undefined;
}

export async function getStoredValues(
  area: StorageAreaName,
  keys: readonly string[],
): Promise<Record<string, unknown>> {
  const chromeArea = getChromeStorage(area);
  if (!chromeArea || typeof chromeArea.get !== 'function') {
    return Object.fromEntries(keys.map((key) => [key, fallbackStorage[area].get(key)]));
  }
  return chromeArea.get([...keys]);
}

export async function setStoredValue<T>(
  area: StorageAreaName,
  key: string,
  value: T,
): Promise<void> {
  await setStoredValues(area, { [key]: value });
}

export async function setStoredValues(
  area: StorageAreaName,
  values: Readonly<Record<string, unknown>>,
): Promise<void> {
  const chromeArea = getChromeStorage(area);
  if (!chromeArea || typeof chromeArea.set !== 'function') {
    for (const [key, value] of Object.entries(values)) fallbackStorage[area].set(key, value);
    return;
  }

  await chromeArea.set(values);
}

export async function removeStoredValue(area: StorageAreaName, key: string): Promise<void> {
  await removeStoredValues(area, [key]);
}

export async function removeStoredValues(
  area: StorageAreaName,
  keys: readonly string[],
): Promise<void> {
  const chromeArea = getChromeStorage(area);
  if (!chromeArea || typeof chromeArea.remove !== 'function') {
    for (const key of keys) fallbackStorage[area].delete(key);
    return;
  }

  await chromeArea.remove([...keys]);
}

export function clearFallbackStorage(): void {
  fallbackStorage.local.clear();
  fallbackStorage.sync.clear();
  fallbackStorage.session.clear();
}
