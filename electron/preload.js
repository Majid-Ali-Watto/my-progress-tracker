const { contextBridge, ipcRenderer } = require('electron');

/** Subscribes to a main-process event; returns an unsubscribe function. */
function listen(channel, fn) {
  const handler = (_e, value) => fn(value);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('desktop', {
  request: (method, path, body) => ipcRenderer.invoke('api:request', { method, path, body }),
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
  saveCsv: (content, name) => ipcRenderer.invoke('csv:save', content, name),
  getTheme: () => ipcRenderer.invoke('theme:get'),
  setTheme: (theme) => ipcRenderer.invoke('theme:set', theme),
  /** The MCP access token (for the AI tools dialog) and a way to replace it */
  getMcpToken: () => ipcRenderer.invoke('mcp:token'),
  regenerateMcpToken: () => ipcRenderer.invoke('mcp:regenerate'),
  onThemeChange: (fn) => listen('theme:changed', fn),
  /** Actions from the tray menu: 'reload' | 'log-activity' */
  onCommand: (fn) => listen('app:command', fn),
});
