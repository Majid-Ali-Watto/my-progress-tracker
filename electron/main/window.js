// The app window (one at a time) and safe external-link handling.
// Closing the window hides it to the tray; the app keeps running until Quit.
const { app, BrowserWindow, shell } = require('electron');
const { APP_TITLE, ICON, PRELOAD, RENDERER_HTML } = require('./config');

let win = null;
let quitting = false;
app.on('before-quit', () => (quitting = true));

/** Open only http(s) URLs in the user's browser. */
function openExternal(url) {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
}

function createWindow({ show = true } = {}) {
  win = new BrowserWindow({
    width: 1200,
    height: 720,
    minWidth: 900,
    minHeight: 500,
    title: APP_TITLE,
    icon: ICON,
    show,
    backgroundColor: '#f5f6f8',
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.removeMenu();
  win.loadFile(RENDERER_HTML);
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: 'deny' };
  });
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    win.hide();
  });
  win.on('closed', () => (win = null));
  return win;
}

/** Shows and focuses the window, creating it if needed. */
function showWindow() {
  if (!win) createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  return win;
}

/** Sends an action to the renderer ('reload', 'log-activity', 'sync-jira'), once it has loaded. */
function sendCommand(command) {
  const target = showWindow();
  const send = () => target.webContents.send('app:command', command);
  if (target.webContents.isLoading()) target.webContents.once('did-finish-load', send);
  else send();
}

/** Tells the renderer to reload data without showing the window. */
function notifyRenderer(command) {
  win?.webContents.send('app:command', command);
}

module.exports = { createWindow, showWindow, sendCommand, notifyRenderer, openExternal };
