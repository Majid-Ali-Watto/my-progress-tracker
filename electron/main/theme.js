// Light / dark / system theme. Electron's nativeTheme drives the renderer's
// prefers-color-scheme, so the CSS needs no theme class. Saved in userData.
const { app, BrowserWindow, nativeTheme } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const THEMES = ['system', 'light', 'dark'];
const file = () => path.join(app.getPath('userData'), 'settings.json');
const listeners = new Set();

function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(file(), 'utf8'));
  } catch {
    return {};
  }
}

function getTheme() {
  return nativeTheme.themeSource;
}

/** Applies and saves a theme, then tells every window and listener (e.g. the tray menu). */
function setTheme(theme) {
  if (!THEMES.includes(theme)) return getTheme();
  nativeTheme.themeSource = theme;
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify({ ...readSettings(), theme }, null, 2));
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send('theme:changed', theme);
  for (const fn of listeners) fn(theme);
  return theme;
}

/** Call once app is ready. */
function loadTheme() {
  const { theme } = readSettings();
  nativeTheme.themeSource = THEMES.includes(theme) ? theme : 'system';
}

const onThemeChange = (fn) => listeners.add(fn);

module.exports = { THEMES, getTheme, setTheme, loadTheme, onThemeChange };
