// Starts the NestJS API (dist/main.js) unless ours is already listening, and stops it on quit.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, INSTALLED, DATA_DIR, PORT, API_BASE, APP_ID } = require('./config');
const { findNode } = require('./node-binary');

let serverProcess = null;

/** 'ours' | 'foreign' (something else owns the port) | 'down' */
async function probe() {
  try {
    const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(1000) });
    const body = res.ok ? await res.json().catch(() => null) : null;
    return body?.app === APP_ID ? 'ours' : 'foreign';
  } catch {
    return 'down';
  }
}

/** Resolves once the API answers; rejects with a message for the user otherwise. */
async function startServer() {
  const state = await probe();
  if (state === 'ours') {
    console.log(`Using API already running at ${API_BASE}`);
    return;
  }
  if (state === 'foreign') {
    throw new Error(`Port ${PORT} is used by another program.\nSet a free PORT in ${DATA_DIR}/.env and restart.`);
  }

  const entry = path.join(ROOT, 'dist', 'main.js');
  if (!fs.existsSync(entry)) throw new Error('dist/main.js not found. Run "make build" first.');

  let exited = null;
  serverProcess = spawn(INSTALLED ? process.execPath : findNode(), [entry], {
    cwd: DATA_DIR, // the API opens ./tickets.db and ./.env
    // The installed app brings no system Node: its own binary runs the API as plain Node.
    env: { ...process.env, PORT: String(PORT), ...(INSTALLED && { ELECTRON_RUN_AS_NODE: '1' }) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverProcess.stdout.on('data', (d) => process.stdout.write(`[api] ${d}`));
  serverProcess.stderr.on('data', (d) => process.stderr.write(`[api] ${d}`));
  serverProcess.on('error', (err) => (exited = err.message));
  serverProcess.on('exit', (code) => {
    exited ??= `exited with code ${code}`;
    serverProcess = null;
  });

  for (let i = 0; i < 60; i++) {
    if (exited) throw new Error(`The API server ${exited}.`);
    if ((await probe()) === 'ours') return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`The API did not answer on ${API_BASE} within 15 seconds.`);
}

function stopServer() {
  if (serverProcess) {
    serverProcess.kill('SIGTERM');
    serverProcess = null;
  }
}

module.exports = { startServer, stopServer };
