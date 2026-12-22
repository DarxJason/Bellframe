const sidePanelButton = document.getElementById('open-side-panel');
const tabButton = document.getElementById('open-tab');

// sidePanel.open must run inside the click's user gesture, so the window ID is
// resolved ahead of time instead of awaited in the handler.
let windowId: number | null = null;
void chrome.windows.getCurrent().then(({ id }) => {
  windowId = typeof id === 'number' ? id : null;
});

sidePanelButton?.addEventListener('click', () => {
  if (windowId !== null) void chrome.sidePanel.open({ windowId }).catch(() => undefined);
});

tabButton?.addEventListener('click', () => {
  location.assign(chrome.runtime.getURL('popup.html?fullscreen=1&return=side-panel'));
});
