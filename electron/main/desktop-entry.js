// Linux desktop integration: the app-menu launcher, "Start at login" (XDG autostart) and the
// AppArmor profile Ubuntu needs before Electron's sandbox can start outside a terminal.
// Also a CLI, used by `make install-desktop` / `make uninstall-desktop`:
//   node electron/main/desktop-entry.js install|uninstall|apparmor
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ROOT, INSTALLED, DATA_DIR, APP_ID, APP_TITLE, ICON } = require('./config');

const ELECTRON = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron');
const dataHome = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
const configHome = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
const MENU_FILE = path.join(dataHome, 'applications', `${APP_ID}.desktop`);
const AUTOSTART_FILE = path.join(configHome, 'autostart', `${APP_ID}.desktop`);

// The installed binary finds its app by itself; a checkout's Electron needs the path.
const COMMAND = INSTALLED ? [process.execPath] : [ELECTRON, ROOT];

const quote = (p) => `"${p.replace(/(["`$\\])/g, '\\$1')}"`;

/** extraArgs: e.g. ['--hidden'] to start in the tray. */
function entry(extraArgs = []) {
  return [
    '[Desktop Entry]',
    'Type=Application',
    `Name=${APP_TITLE}`,
    'Comment=Track Jira tickets and other work',
    `Exec=${[...COMMAND.map(quote), ...extraArgs].join(' ')}`,
    `Path=${DATA_DIR}`,
    `Icon=${ICON}`,
    'Terminal=false',
    'Categories=Office;ProjectManagement;',
    `StartupWMClass=${APP_ID}`,
    'X-GNOME-Autostart-enabled=true',
    '',
  ].join('\n');
}

/**
 * Ubuntu 24.04+ blocks unprivileged user namespaces (kernel.apparmor_restrict_unprivileged_userns=1),
 * so Chromium's sandbox aborts when the app is started from the app menu. Like the profiles shipped
 * for Chrome or VS Code, this one only allows user namespaces for this Electron binary.
 */
function apparmorProfile() {
  return [
    `# ${APP_TITLE}: let Electron's sandbox use user namespaces. Installed by make install-desktop.`,
    'abi <abi/4.0>,',
    'include <tunables/global>',
    '',
    `profile ${APP_ID} "${fs.realpathSync(ELECTRON)}" flags=(unconfined) {`,
    '  userns,',
    `  include if exists <local/${APP_ID}>`,
    '}',
    '',
  ].join('\n');
}

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

const isAutostartEnabled = () => fs.existsSync(AUTOSTART_FILE);

function setAutostart(enabled) {
  if (enabled) write(AUTOSTART_FILE, entry(['--hidden']));
  else fs.rmSync(AUTOSTART_FILE, { force: true });
}

function installMenuEntry() {
  if (!fs.existsSync(ELECTRON)) throw new Error(`Electron not found at ${ELECTRON}. Run "make install" first.`);
  write(MENU_FILE, entry());
  return MENU_FILE;
}

function uninstallMenuEntry() {
  fs.rmSync(MENU_FILE, { force: true });
  setAutostart(false);
}

if (require.main === module) {
  const cmd = process.argv[2];
  if (cmd === 'install') console.log(`Installed ${installMenuEntry()}`);
  else if (cmd === 'uninstall') {
    uninstallMenuEntry();
    console.log('Removed the app-menu entry and autostart');
  } else if (cmd === 'apparmor') process.stdout.write(apparmorProfile());
  else {
    console.error('usage: node electron/main/desktop-entry.js install|uninstall|apparmor');
    process.exit(1);
  }
}

module.exports = { isAutostartEnabled, setAutostart, installMenuEntry, uninstallMenuEntry };
