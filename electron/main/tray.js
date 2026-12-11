// Top-bar (tray) icon: open the app, sync Jira, log activity, theme, start at login, quit.
const { app, Menu, Notification, Tray } = require('electron');
const { apiRequest } = require('./api-client');
const { APP_TITLE, TRAY_ICON } = require('./config');
const { isAutostartEnabled, setAutostart } = require('./desktop-entry');
const { THEMES, getTheme, onThemeChange, setTheme } = require('./theme');
const { notifyRenderer, sendCommand, showWindow } = require('./window');

let tray = null;
let syncing = false;

function notify(body) {
  if (Notification.isSupported()) new Notification({ title: APP_TITLE, body, silent: true }).show();
}

/** Syncs everything changed since the last sync, like the background sync. */
async function syncNow() {
  syncing = true;
  buildMenu();
  const res = await apiRequest('POST', '/jira/sync', {});
  syncing = false;
  buildMenu();
  if (!res.ok) return notify(`Jira sync failed: ${res.error}`);
  const { fetched, created, updated } = res.data;
  notify(fetched ? `Jira sync done: ${created} new, ${updated} updated` : 'Jira sync done: nothing changed');
  notifyRenderer('reload');
}

function buildMenu() {
  const label = { system: 'System', light: 'Light', dark: 'Dark' };
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: `Open ${APP_TITLE}`, click: () => showWindow() },
      { type: 'separator' },
      { label: syncing ? 'Syncing Jira…' : 'Sync Jira now', enabled: !syncing, click: syncNow },
      { label: 'Log activity…', click: () => sendCommand('log-activity') },
      { type: 'separator' },
      {
        label: 'Theme',
        submenu: THEMES.map((t) => ({
          label: label[t],
          type: 'radio',
          checked: getTheme() === t,
          click: () => setTheme(t),
        })),
      },
      {
        label: 'Start at login',
        type: 'checkbox',
        checked: isAutostartEnabled(),
        click: (item) => setAutostart(item.checked),
      },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() },
    ]),
  );
}

function createTray() {
  tray = new Tray(TRAY_ICON);
  tray.setToolTip(APP_TITLE);
  tray.on('click', () => showWindow()); // Windows/macOS; most Linux trays open the menu instead
  buildMenu();
  onThemeChange(buildMenu);
  return tray;
}

module.exports = { createTray };
