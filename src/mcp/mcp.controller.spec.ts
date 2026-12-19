import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { McpAuthService, MCP_TOKEN_FILE } from './mcp-auth.service';
import { McpController } from './mcp.controller';
import { McpServerService } from './mcp-server.service';
import { readMcpToken } from './mcp-token';

const port = Number(process.env.PORT ?? 47821);
const host = `127.0.0.1:${port}`;
const initialize = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'test', version: '1.0.0' },
  },
};

describe('McpController auth', () => {
  let app: INestApplication;
  let dir: string;
  let file: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'mcp-controller-'));
    file = join(dir, '.mcp-token');
    const moduleRef = await Test.createTestingModule({
      controllers: [McpController],
      providers: [
        McpAuthService,
        { provide: MCP_TOKEN_FILE, useValue: file },
        // An MCP server without tools: enough to test the protocol handshake.
        {
          provide: McpServerService,
          useValue: {
            createServer: () =>
              new McpServer({ name: 'test-server', version: '0.0.0' }),
          },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init(); // runs McpAuthService.onModuleInit: creates the token file
  });

  afterAll(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const post = () =>
    request(app.getHttpServer() as Server)
      .post('/mcp')
      .set('Host', host)
      .set('Accept', 'application/json, text/event-stream')
      .set('Content-Type', 'application/json');

  it('answers 401 with WWW-Authenticate when no token is sent', async () => {
    const res = await post().send(initialize);
    expect(res.status).toBe(401);
    expect(res.headers['www-authenticate']).toBe('Bearer');
    expect(res.text).not.toContain(readMcpToken(file) as string);
  });

  it('answers 401 for a wrong token', async () => {
    const res = await post()
      .set('Authorization', 'Bearer not-the-token')
      .send(initialize);
    expect(res.status).toBe(401);
    expect(res.headers['www-authenticate']).toBe('Bearer');
  });

  it('answers 401 for a GET without a token before any MCP handling', async () => {
    const res = await request(app.getHttpServer() as Server)
      .get('/mcp')
      .set('Host', host);
    expect(res.status).toBe(401);
  });

  it('serves MCP initialize with the right token', async () => {
    const token = readMcpToken(file) as string;
    const res = await post()
      .set('Authorization', `Bearer ${token}`)
      .send(initialize);
    expect(res.status).toBe(200);
    const body = res.body as { result: { serverInfo: { name: string } } };
    expect(body.result.serverInfo.name).toBe('test-server');
  });

  it('still refuses browser requests (Origin header) before auth', async () => {
    const res = await post()
      .set('Origin', 'http://evil.example')
      .send(initialize);
    expect(res.status).toBe(403);
  });
});
