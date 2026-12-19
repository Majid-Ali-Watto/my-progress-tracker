import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  closeSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';

/** Token file, next to tickets.db (both are relative to the API's working directory). Git-ignored. */
export const MCP_TOKEN_FILE_NAME = '.mcp-token';

export function defaultMcpTokenFile(): string {
  return resolve(process.cwd(), MCP_TOKEN_FILE_NAME);
}

function newToken(): string {
  return randomBytes(32).toString('base64url');
}

/** The token in the file, or null when there is none. */
export function readMcpToken(file: string): string | null {
  try {
    const token = readFileSync(file, 'utf8').trim();
    return token || null;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

/**
 * Creates the token file if it is missing and returns the token in it. 'wx' fails if the file
 * exists, so an existing token is never replaced here; mode 0600 applies from the first byte.
 */
export function ensureMcpToken(file: string): string {
  const existing = readMcpToken(file);
  if (existing) return existing;
  const token = newToken();
  let fd: number;
  try {
    fd = openSync(file, 'wx', 0o600);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    const raced = readMcpToken(file);
    if (raced) return raced;
    throw new Error(
      `${file} exists but is empty: delete it and restart the API`,
    );
  }
  try {
    writeFileSync(fd, token);
  } finally {
    closeSync(fd);
  }
  return token;
}

/** Replaces the token atomically (write a new file, then rename over the old one). */
export function regenerateMcpToken(file: string): string {
  const token = newToken();
  const tmp = `${file}.${process.pid}.tmp`;
  const fd = openSync(tmp, 'wx', 0o600);
  try {
    writeFileSync(fd, token);
  } catch (err) {
    closeSync(fd);
    unlinkSync(tmp);
    throw err;
  }
  closeSync(fd);
  renameSync(tmp, file);
  return token;
}

/** Checks an `Authorization: Bearer <token>` header against the expected token in constant time. */
export function isBearerAuthorized(
  header: string | undefined,
  expected: string,
): boolean {
  const match = /^Bearer\s+(\S+)$/i.exec(header ?? '');
  if (!match) return false;
  const given = Buffer.from(match[1], 'utf8');
  const want = Buffer.from(expected, 'utf8');
  return given.length === want.length && timingSafeEqual(given, want);
}
