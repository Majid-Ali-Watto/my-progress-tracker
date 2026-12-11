// Finds the system Node that runs the API (sqlite3 is built for it, not for Electron's Node).
// Launched from the app menu there is no shell profile, so nvm's node is not on PATH.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function findNode() {
  if (process.env.NODE_BINARY) return process.env.NODE_BINARY;
  try {
    const found = execFileSync('sh', ['-c', 'command -v node'], { encoding: 'utf8' }).trim();
    if (found) return found;
  } catch {
    // not on PATH: fall through to nvm
  }
  const nvm = path.join(process.env.NVM_DIR || path.join(os.homedir(), '.nvm'), 'versions/node');
  const versions = fs.existsSync(nvm)
    ? fs.readdirSync(nvm).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    : [];
  if (!versions.length) throw new Error('No system Node.js found. Install it, or set NODE_BINARY in .env.');
  return path.join(nvm, versions.at(-1), 'bin', 'node');
}

module.exports = { findNode };
