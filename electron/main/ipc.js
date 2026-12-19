// IPC handlers behind window.desktop (see ../preload.js).
const { BrowserWindow, ipcMain, dialog } = require('electron');
const fs = require('node:fs');
const { apiRequest } = require('./api-client');
const { getTheme, setTheme } = require('./theme');
const { getMcpToken, regenerateMcpToken } = require('./mcp-token');
const { openExternal } = require('./window');

function registerIpcHandlers() {
  ipcMain.handle('api:request', (_e, { method, path: p, body }) => apiRequest(method, p, body));

  ipcMain.handle('shell:open', (_e, url) => openExternal(url));

  ipcMain.handle('theme:get', () => getTheme());
  ipcMain.handle('theme:set', (_e, theme) => setTheme(theme));

  // The MCP bearer token: only this window's dialog asks for it (never sent over REST).
  ipcMain.handle('mcp:token', () => getMcpToken());
  ipcMain.handle('mcp:regenerate', () => regenerateMcpToken());

  // name: file name prefix, e.g. 'tickets' -> tickets-2026-12-12.csv
  ipcMain.handle('csv:save', async (e, content, name = 'tickets') => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      defaultPath: `${String(name).replace(/[^\w-]/g, '') || 'export'}-${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [{ name: 'CSV files', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return null;
    fs.writeFileSync(filePath, content, 'utf-8');
    return filePath;
  });
}

module.exports = { registerIpcHandlers };
