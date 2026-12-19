import {
  mkdtempSync,
  rmSync,
  statSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { McpAuthService } from './mcp-auth.service';
import {
  ensureMcpToken,
  isBearerAuthorized,
  readMcpToken,
  regenerateMcpToken,
} from './mcp-token';

describe('MCP token', () => {
  let dir: string;
  let file: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'mcp-token-'));
    file = join(dir, '.mcp-token');
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('creates a 32-byte base64url token with mode 0600 on first start', () => {
    const token = ensureMcpToken(file);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(readFileSync(file, 'utf8')).toBe(token);
  });

  it('reuses the same token across restarts', () => {
    const first = ensureMcpToken(file);
    const second = ensureMcpToken(file);
    expect(second).toBe(first);
    expect(readMcpToken(file)).toBe(first);
  });

  it('refuses to start with an empty token file instead of overwriting it', () => {
    writeFileSync(file, '', { mode: 0o600 });
    expect(() => ensureMcpToken(file)).toThrow(/exists but is empty/);
  });

  it('regenerates atomically and keeps mode 0600', () => {
    const before = ensureMcpToken(file);
    const after = regenerateMcpToken(file);
    expect(after).not.toBe(before);
    expect(readMcpToken(file)).toBe(after);
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  it('compares bearer tokens exactly, with the scheme case-insensitive', () => {
    expect(isBearerAuthorized('Bearer abc', 'abc')).toBe(true);
    expect(isBearerAuthorized('bearer abc', 'abc')).toBe(true);
    expect(isBearerAuthorized('Bearer abd', 'abc')).toBe(false);
    expect(isBearerAuthorized('Bearer abcd', 'abc')).toBe(false);
    expect(isBearerAuthorized('Basic abc', 'abc')).toBe(false);
    expect(isBearerAuthorized('Bearer', 'abc')).toBe(false);
    expect(isBearerAuthorized(undefined, 'abc')).toBe(false);
  });
});

describe('McpAuthService', () => {
  let dir: string;
  let file: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'mcp-auth-'));
    file = join(dir, '.mcp-token');
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('accepts only the token currently in the file, including after regeneration', () => {
    const service = new McpAuthService(file);
    service.onModuleInit();
    const token = readMcpToken(file) as string;
    expect(service.isAuthorized(`Bearer ${token}`)).toBe(true);
    expect(service.isAuthorized(undefined)).toBe(false);
    expect(service.isAuthorized('Bearer wrong')).toBe(false);

    const next = regenerateMcpToken(file);
    expect(service.isAuthorized(`Bearer ${token}`)).toBe(false);
    expect(service.isAuthorized(`Bearer ${next}`)).toBe(true);
  });
});
