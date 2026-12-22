import {
  handleAlarm,
  handleInstalled,
  handleSettingsMessage,
  handleStartup,
  handleStorageChange,
  openWelcomeOnInstall,
  signOutOnMajorUpdate,
} from './handlers';
import {
  OPEN_POPUP_MESSAGE,
  applyStoredLaunchSurface,
  closeSidePanelAndOpenPopup,
} from '../launch-surface';
import { STORAGE_KEYS } from '../storage/keys';

let settingsPersistenceQueue: Promise<void> = Promise.resolve();

async function configureSidePanel(): Promise<void> {
  try {
    await applyStoredLaunchSurface();
  } catch {
    // The manifest entry still keeps Bellframe available in Chrome's side-panel picker.
  }
}

chrome.runtime.onInstalled.addListener((details) => {
  void restrictLocalStorage();
  void configureSidePanel();
  void handleInstalled();
  void openWelcomeOnInstall(details.reason).catch(() => undefined);
  void signOutOnMajorUpdate(details.reason, details.previousVersion).catch(() => undefined);
});

chrome.runtime.onStartup.addListener(() => {
  void restrictLocalStorage();
  void configureSidePanel();
  void handleStartup();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  void handleAlarm(alarm);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes[STORAGE_KEYS.launchSurface]) {
    void configureSidePanel();
  }
  if (changes[STORAGE_KEYS.settings] || changes[STORAGE_KEYS.focusTimer]) {
    void handleStorageChange(changes, areaName);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (
    sender.id === chrome.runtime.id &&
    (message as { type?: unknown } | null)?.type === OPEN_POPUP_MESSAGE &&
    typeof (message as { windowId?: unknown }).windowId === 'number'
  ) {
    closeSidePanelAndOpenPopup((message as { windowId: number }).windowId)
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (
    sender.id !== chrome.runtime.id ||
    !message ||
    typeof message !== 'object' ||
    (message as { type?: unknown }).type !== 'bellframe:persist-settings:v1'
  ) {
    return false;
  }

  settingsPersistenceQueue = settingsPersistenceQueue.then(async () => {
    try {
      const settings = await handleSettingsMessage(message);
      sendResponse({ ok: true, settings });
    } catch (error) {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : 'Settings could not be saved.',
      });
    }
  });
  // Keeping the response channel open also keeps the MV3 worker alive after
  // the popup closes, until the durable chrome.storage.local write completes.
  return true;
});

async function restrictLocalStorage(): Promise<void> {
  const storageArea = chrome.storage.local as chrome.storage.LocalStorageArea & {
    setAccessLevel?: (details: { accessLevel: 'TRUSTED_CONTEXTS' }) => Promise<void>;
  };
  if (!storageArea.setAccessLevel) return;
  try {
    await storageArea.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  } catch {
    // Older Chromium versions may not expose this optional hardening API.
  }
}

void restrictLocalStorage();
void configureSidePanel();
