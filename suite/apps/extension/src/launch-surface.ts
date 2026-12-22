import { STORAGE_KEYS } from './storage/keys';

export type LaunchSurface = 'side-panel' | 'popup';

export const DEFAULT_LAUNCH_SURFACE: LaunchSurface = 'side-panel';

export function parseLaunchSurface(value: unknown): LaunchSurface {
  return value === 'popup' || value === 'side-panel' ? value : DEFAULT_LAUNCH_SURFACE;
}

export async function readLaunchSurface(): Promise<LaunchSurface> {
  const storage = globalThis.chrome?.storage?.local;
  if (!storage?.get) return DEFAULT_LAUNCH_SURFACE;
  const values = await storage.get(STORAGE_KEYS.launchSurface);
  return parseLaunchSurface(values[STORAGE_KEYS.launchSurface]);
}

export async function applyLaunchSurface(surface: LaunchSurface): Promise<void> {
  const sidePanel = globalThis.chrome?.sidePanel;
  if (!sidePanel?.setPanelBehavior) return;
  await sidePanel.setPanelBehavior({ openPanelOnActionClick: surface === 'side-panel' });
}

export async function applyStoredLaunchSurface(): Promise<void> {
  await applyLaunchSurface(await readLaunchSurface());
}

export async function saveLaunchSurface(surface: LaunchSurface): Promise<void> {
  const storage = globalThis.chrome?.storage?.local;
  if (storage?.set) {
    await storage.set({ [STORAGE_KEYS.launchSurface]: surface });
  }
  await applyLaunchSurface(surface);
}

async function getCurrentWindowId(): Promise<number | null> {
  const windowsApi = globalThis.chrome?.windows;
  if (!windowsApi?.getCurrent) return null;
  const currentWindow = await windowsApi.getCurrent();
  return typeof currentWindow.id === 'number' ? currentWindow.id : null;
}

/**
 * Switches the live extension surface and saves the same choice for future
 * toolbar clicks. The optional APIs are feature-detected for older Chrome
 * versions, where the saved choice still takes effect on the next open.
 */
export async function switchLaunchSurface(surface: LaunchSurface): Promise<void> {
  const chromeApi = globalThis.chrome;
  if (!chromeApi) {
    await saveLaunchSurface(surface);
    return;
  }

  if (surface === 'side-panel') {
    const windowIdPromise = getCurrentWindowId();
    const preferencePromise = saveLaunchSurface(surface);
    try {
      const windowId = await windowIdPromise;
      if (windowId === null || !chromeApi.sidePanel?.open) return;
      await chromeApi.sidePanel.open({ windowId });
      globalThis.close?.();
    } finally {
      await preferencePromise;
    }
    return;
  }

  // The side panel page is destroyed once the panel closes, so the worker closes it and then
  // opens the popup (openPopup needs no user gesture there). The preference must be saved first:
  // while openPanelOnActionClick is true, openPopup() opens the side panel instead.
  await saveLaunchSurface(surface);
  const windowId = await getCurrentWindowId();
  if (windowId === null) return;
  await chromeApi.runtime.sendMessage({ type: OPEN_POPUP_MESSAGE, windowId });
}

export const OPEN_POPUP_MESSAGE = 'bellframe:open-popup:v1';

/** Runs in the background worker: close the side panel, then show the popup. */
export async function closeSidePanelAndOpenPopup(windowId: number): Promise<void> {
  const { sidePanel, action } = chrome;
  if (sidePanel?.close) {
    await sidePanel.close({ windowId });
  } else {
    // Older Chrome: disabling the panel closes it; re-enable for later use.
    await sidePanel.setOptions({ enabled: false });
    await sidePanel.setOptions({ enabled: true });
  }
  await (action as { openPopup: (o: { windowId: number }) => Promise<void> }).openPopup({
    windowId,
  });
}
