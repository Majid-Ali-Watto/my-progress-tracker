// REPL driver for the Progress Tracker desktop app.
//
// Runs as an Electron *main* script: starts its own API (dist/main.js) on a COPY of
// tickets.db, loads the real renderer (electron/renderer + electron/preload.js) in an
// invisible offscreen window, then reads commands from stdin, one per line.
//
//   node_modules/electron/dist/electron --no-sandbox .claude/skills/run-my-progress-tracker/driver.cjs
//
// Env: PORT (47829) · THEME system|light|dark (light) · SHOT_DIR (/tmp/progress-tracker-shots)
//      WORK_DIR (/tmp/progress-tracker-run) · FRESH_DB=1 (start from an empty DB)
//      AUTO_SYNC=<minutes> (background Jira sync of the copy; default off)
//      NODE_BINARY (system node for the API; default: node on PATH, else newest nvm node)
const { app, BrowserWindow, ipcMain, nativeTheme } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const ROOT = path.resolve(__dirname, '../../..');
const { findNode } = require(path.join(ROOT, 'electron/main/node-binary.js'));
const PORT = Number(process.env.PORT || 47829); // the app itself uses 47821
const API = `http://127.0.0.1:${PORT}`;
const THEME = ['system', 'dark'].includes(process.env.THEME) ? process.env.THEME : 'light';
const SHOT_DIR = process.env.SHOT_DIR || '/tmp/progress-tracker-shots';
const WORK_DIR = process.env.WORK_DIR || '/tmp/progress-tracker-run';

const log = (...a) => console.log(...a);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- API server on a copy of the data ----------
let server;
async function startApi() {
  const entry = path.join(ROOT, 'dist/main.js');
  if (!fs.existsSync(entry)) throw new Error('dist/main.js missing: run `npm run build` first');
  fs.rmSync(WORK_DIR, { recursive: true, force: true });
  fs.mkdirSync(WORK_DIR, { recursive: true });
  // The API opens ./tickets.db and ./.env relative to its cwd.
  if (!process.env.FRESH_DB && fs.existsSync(path.join(ROOT, 'tickets.db'))) {
    fs.copyFileSync(path.join(ROOT, 'tickets.db'), path.join(WORK_DIR, 'tickets.db'));
  }
  if (fs.existsSync(path.join(ROOT, '.env'))) fs.copyFileSync(path.join(ROOT, '.env'), path.join(WORK_DIR, '.env'));

  server = spawn(findNode(), [entry], {
    cwd: WORK_DIR,
    // .env (copied above) does not override these: no background Jira syncs unless AUTO_SYNC is set.
    env: { ...process.env, PORT: String(PORT), JIRA_AUTO_SYNC_MINUTES: process.env.AUTO_SYNC || '0' },
    stdio: ['ignore', fs.openSync(path.join(WORK_DIR, 'api.log'), 'w'), fs.openSync(path.join(WORK_DIR, 'api.log'), 'a')],
  });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await (await fetch(`${API}/health`)).json()).app === 'my-progress-tracker') return;
    } catch {}
    await wait(250);
  }
  throw new Error(`API did not start on ${API}; see ${WORK_DIR}/api.log`);
}

// ---------- IPC the preload expects (mirrors electron/main/ipc.js) ----------
async function apiRequest(method = 'GET', p, body) {
  const res = await fetch(API + p, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) return { ok: false, status: res.status, error: [].concat(data?.message ?? text).join('\n') };
  return { ok: true, status: res.status, data };
}
ipcMain.handle('api:request', (_e, { method, path: p, body }) => apiRequest(method, p, body));
ipcMain.handle('shell:open', (_e, url) => log(`[openExternal] ${url}`));
// The driver's API runs in WORK_DIR, so its token file is there too.
const driverTokenFile = path.join(WORK_DIR, '.mcp-token');
const { getMcpToken, regenerateMcpToken } = require(path.join(ROOT, 'electron/main/mcp-token.js'));
ipcMain.handle('mcp:token', () => getMcpToken(driverTokenFile));
ipcMain.handle('mcp:regenerate', () => regenerateMcpToken(driverTokenFile));
ipcMain.handle('theme:get', () => nativeTheme.themeSource);
ipcMain.handle('theme:set', (e, theme) => {
  nativeTheme.themeSource = theme;
  e.sender.send('theme:changed', theme);
  log(`[theme] ${theme}`);
  return theme;
});
ipcMain.handle('csv:save', (_e, content, name = 'export') => {
  const file = path.join(SHOT_DIR, `${String(name).replace(/[^\w-]/g, '') || 'export'}.csv`);
  fs.writeFileSync(file, content);
  log(`[csv] ${file}`);
  return file;
});

// ---------- Commands ----------
let win;
const js = (code) => win.webContents.executeJavaScript(code, true);
const q = (s) => JSON.stringify(s);
const MODS = { shift: 'shiftKey', ctrl: 'ctrlKey', meta: 'metaKey', alt: 'altKey' };
/** ['#a', 'b', 'shift'] -> ['#a b', ['shift']]: trailing modifier words, the rest is the selector. */
function splitMods(args) {
  let i = args.length;
  while (i > 1 && args[i - 1] in MODS) i--;
  return [args.slice(0, i).join(' '), args.slice(i)];
}

const COMMANDS = {
  help: () => log(`commands: ${Object.keys(COMMANDS).join(', ')}`),
  // ss [name]            screenshot -> $SHOT_DIR/<name>.png
  async ss(name = `ss-${Date.now()}`) {
    await wait(300); // let transitions/animations settle
    const file = path.join(SHOT_DIR, `${name}.png`);
    fs.writeFileSync(file, (await win.webContents.capturePage()).toPNG());
    log(`screenshot: ${file}`);
  },
  // click <css> [shift|ctrl ...]   click first match (modifiers for multi-select)
  async click(...args) {
    const [sel, mods] = splitMods(args);
    const init = Object.fromEntries(mods.map((m) => [MODS[m], true]));
    log(await js(`(() => { const e = document.querySelector(${q(sel)}); if (!e) return 'no match: ' + ${q(sel)};
      e.dispatchEvent(new MouseEvent('click', { bubbles: true, ...${JSON.stringify(init)} })); return 'clicked'; })()`));
  },
  async dblclick(...parts) {
    const sel = parts.join(' ');
    log(await js(`(() => { const e = document.querySelector(${q(sel)}); if (!e) return 'no match';
      e.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); return 'dblclicked'; })()`));
  },
  // row <n> [shift|ctrl]  click the n-th table row (1-based)
  row: (n, ...mods) => COMMANDS.click(`#tickets tbody tr:nth-child(${Number(n)})`, ...mods),
  // key <Key> [shift|ctrl ...]     real keyboard input to the focused element (e.g. key ArrowDown, key n, key Escape)
  async key(k, ...mods) {
    const modifiers = mods.map((m) => m.replace('ctrl', 'control'));
    // Electron key codes differ from DOM key names: ArrowDown -> Down, etc.
    const keyCode = { ArrowDown: 'Down', ArrowUp: 'Up', ArrowLeft: 'Left', ArrowRight: 'Right' }[k] ?? k;
    for (const type of ['keyDown', 'char', 'keyUp']) {
      if (type === 'char' && keyCode.length !== 1) continue;
      win.webContents.sendInputEvent({ type, keyCode, modifiers });
    }
    await wait(150);
    log(`key ${k}`);
  },
  // type <css> <text...>  set an input's value and fire input/change (the selector must not contain spaces)
  async type(sel, ...words) {
    log(await js(`(() => { const e = document.querySelector(${q(sel)}); if (!e) return 'no match'; e.focus(); e.value = ${q(words.join(' '))};
      e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return 'typed'; })()`));
    await wait(400); // search is debounced 200 ms
  },
  // select <css> <value>  choose a <select> option and fire change
  select: (sel, value) => COMMANDS.type(sel, value),
  // text <css>            print textContent of all matches (selector may contain spaces)
  async text(...parts) {
    const sel = parts.join(' ');
    log(await js(`[...document.querySelectorAll(${q(sel)})].map((e) => e.textContent.trim()).join('\\n')`));
  },
  // eval <js>             run JS in the page, print the result
  async eval(...code) {
    log(JSON.stringify(await js(code.join(' ')), null, 1));
  },
  // api <METHOD> <path> [json]   call the API directly (same copy of the DB)
  async api(method, p, ...json) {
    log(JSON.stringify(await apiRequest(method.toUpperCase(), p, json.length ? JSON.parse(json.join(' ')) : undefined)).slice(0, 2000));
  },
  wait: (ms) => wait(Number(ms) || 500),
  // command <name>        send a tray-menu action to the renderer: reload | log-activity
  command(name) {
    win.webContents.send('app:command', name);
    return wait(400);
  },
  async reload() {
    await win.reload();
    await waitForRows();
  },
  quit: () => shutdown(),
};

async function waitForRows() {
  for (let i = 0; i < 40; i++) {
    if (await js(`!!document.querySelector('#tickets tbody tr[data-id]') || !document.querySelector('#empty').hidden`)) return;
    await wait(250);
  }
}

function shutdown() {
  server?.kill('SIGTERM');
  app.quit();
}

// ---------- Boot ----------
app.setPath('userData', path.join(WORK_DIR, `userdata-${THEME}`)); // own localStorage, not the real app's
nativeTheme.themeSource = THEME;

app.whenReady().then(async () => {
  try {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    await startApi();
    win = new BrowserWindow({
      width: Number(process.env.WIDTH || 1280),
      height: Number(process.env.HEIGHT || 760),
      show: false,
      webPreferences: { preload: path.join(ROOT, 'electron/preload.js'), contextIsolation: true, sandbox: true, offscreen: true },
    });
    win.webContents.on('console-message', (e) => e.level !== 'info' && log(`[console.${e.level}] ${e.message}`));
    await win.loadFile(path.join(ROOT, 'electron/renderer/index.html'));
    await waitForRows();
    log(`ready (api ${API}, db copy in ${WORK_DIR}, theme ${THEME}, shots -> ${SHOT_DIR})`);
  } catch (err) {
    log(`ERROR ${err.message}`);
    return shutdown();
  }

  // Run commands strictly one after another; quit when stdin closes.
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  let chain = Promise.resolve();
  rl.on('line', (line) => {
    const [cmd, ...args] = line.trim().split(/\s+/);
    if (!cmd || cmd.startsWith('#')) return;
    chain = chain.then(async () => {
      log(`> ${line.trim()}`);
      const fn = COMMANDS[cmd];
      if (!fn) return log(`ERROR unknown command "${cmd}" (try: help)`);
      try {
        await fn(...args);
      } catch (err) {
        log(`ERROR ${err.message}`);
      }
    });
  });
  rl.on('close', () => chain.then(shutdown));
});
