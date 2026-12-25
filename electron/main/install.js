// Where the app runs from: a checkout (`electron .`) or the .deb in /opt (packaging/build-deb.sh).
const os = require('node:os');
const path = require('node:path');

/** Electron loads an installed app from resources/app, next to its own binary. */
const isInstalled = (root, resources = process.resourcesPath) =>
  Boolean(resources) && root === path.join(resources, 'app');

/** Folder of tickets.db, .env and .mcp-token: the checkout, or the user's own for an install (/opt is read-only). */
function dataDir(root, resources = process.resourcesPath, env = process.env) {
  if (!isInstalled(root, resources)) return root;
  return path.join(env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'my-progress-tracker');
}

module.exports = { isInstalled, dataDir };
