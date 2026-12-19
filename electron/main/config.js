// Shared main-process settings. Loads .env once so PORT matches the API's.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

// An uncommon default port: 3000 and friends are usually taken by other projects.
const PORT = process.env.PORT || 47821;
const ASSETS = path.join(__dirname, '..', 'assets');

module.exports = {
  ROOT,
  PORT,
  API_BASE: `http://127.0.0.1:${PORT}`,
  /** Bearer token for /mcp; the API reads the same file from its working directory (the repo root). */
  MCP_TOKEN_FILE: path.join(ROOT, '.mcp-token'),
  /** What GET /health must report for the API on PORT to count as ours (src/app.controller.ts). */
  APP_ID: 'my-progress-tracker',
  APP_TITLE: 'Progress Tracker',
  PRELOAD: path.join(__dirname, '..', 'preload.js'),
  RENDERER_HTML: path.join(__dirname, '..', 'renderer', 'index.html'),
  ICON: path.join(ASSETS, 'icon.png'),
  TRAY_ICON: path.join(ASSETS, 'tray.png'),
};
