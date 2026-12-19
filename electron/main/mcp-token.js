// The MCP access token (.mcp-token in the repo root, where the API also looks for it). The
// API checks it on every /mcp request, so a regenerated token takes effect at once. Same file
// rules as src/mcp/mcp-token.ts: created 0600 with 'wx', replaced by an atomic rename.
const crypto = require('node:crypto');
const fs = require('node:fs');
const { MCP_TOKEN_FILE } = require('./config');

const newToken = () => crypto.randomBytes(32).toString('base64url');

function readToken(file) {
  try {
    return fs.readFileSync(file, 'utf8').trim() || null;
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

/** The current token; creates the file first if it is missing. */
function getMcpToken(file = MCP_TOKEN_FILE) {
  const existing = readToken(file);
  if (existing) return existing;
  const token = newToken();
  let fd;
  try {
    fd = fs.openSync(file, 'wx', 0o600);
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    const raced = readToken(file);
    if (raced) return raced;
    throw new Error(`${file} exists but is empty: delete it and restart the app`);
  }
  try {
    fs.writeFileSync(fd, token);
  } finally {
    fs.closeSync(fd);
  }
  return token;
}

/** Replaces the token; the running API picks it up on its next request. */
function regenerateMcpToken(file = MCP_TOKEN_FILE) {
  const token = newToken();
  const tmp = `${file}.${process.pid}.tmp`;
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try {
    fs.writeFileSync(fd, token);
  } catch (err) {
    fs.closeSync(fd);
    fs.unlinkSync(tmp);
    throw err;
  }
  fs.closeSync(fd);
  fs.renameSync(tmp, file);
  return token;
}

module.exports = { getMcpToken, regenerateMcpToken };
