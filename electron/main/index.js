// Electron main process: one instance, starts the NestJS API (unless ours is already
// running), shows the window and the tray icon. Closing the window keeps the app in the
// tray, so background Jira syncs keep running; "Quit" in the tray menu exits.
//   --hidden   start in the tray without showing the window (used by "Start at login")
const { app, dialog } = require('electron');
const { startServer, stopServer } = require('./api-server');
const { APP_TITLE } = require('./config');
const { registerIpcHandlers } = require('./ipc');
const { loadTheme } = require('./theme');
const { createTray } = require('./tray');
const { createWindow, showWindow } = require('./window');

if (!app.requestSingleInstanceLock()) {
  app.quit(); // already running: the first instance shows its window
} else {
  app.on('second-instance', () => showWindow());
  registerIpcHandlers();

  app.whenReady().then(async () => {
    loadTheme();
    try {
      await startServer();
    } catch (err) {
      dialog.showErrorBox(`${APP_TITLE} can't start`, err.message);
      app.exit(1);
      return;
    }
    createTray();
    createWindow({ show: !process.argv.includes('--hidden') });
  });

  app.on('window-all-closed', () => {}); // stay in the tray
  app.on('before-quit', stopServer);
  process.on('exit', stopServer);
  // Logout or `kill`: quit properly so the API and Electron's helper processes stop too.
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => app.quit());
}
