const $ = (id: string) => document.getElementById(id) as HTMLElement;

chrome.runtime.sendMessage({ type: 'ics:status' }).then((r: { ok: boolean; data?: { connected: boolean } }) => {
  $('status').textContent = r?.ok && r.data?.connected ? 'Calendar connected. Open a Calendly page to see your best times.' : 'No calendar connected yet. Add one in Settings.';
});

// Opening the side panel needs a click, which this button provides.
$('open-panel').addEventListener('click', async () => {
  const win = await chrome.windows.getCurrent();
  if (win.id !== undefined) await chrome.sidePanel.open({ windowId: win.id });
  window.close();
});

$('settings').addEventListener('click', (e) => {
  e.preventDefault();
  void chrome.runtime.openOptionsPage();
});
export {};
