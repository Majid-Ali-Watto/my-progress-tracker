import {
  All,
  Controller,
  ForbiddenException,
  Get,
  Req,
  Res,
} from '@nestjs/common';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import { McpServerService } from './mcp-server.service';
import { McpAuthService } from './mcp-auth.service';

const port = () => Number(process.env.PORT ?? 47821);

/**
 * MCP over Streamable HTTP at /mcp, stateless: a fresh server and transport per request.
 * Only local AI tools can reach it: the API listens on 127.0.0.1, the Host header must be
 * 127.0.0.1/localhost (DNS rebinding), browser requests (any Origin header) are refused, and
 * every request needs `Authorization: Bearer <token>` (the token lives in .mcp-token).
 */
@Controller()
export class McpController {
  /** Bumped by every MCP write; the desktop app polls GET /changes to refresh. */
  private version = 0;

  constructor(
    private readonly mcpServer: McpServerService,
    private readonly auth: McpAuthService,
  ) {}

  @All('mcp')
  async handle(@Req() req: Request, @Res() res: Response) {
    if (req.headers.origin) {
      throw new ForbiddenException('Browser requests are not allowed');
    }
    if (!this.auth.isAuthorized(req.headers.authorization)) {
      res.setHeader('WWW-Authenticate', 'Bearer');
      res
        .status(401)
        .json({ statusCode: 401, message: 'Missing or invalid bearer token' });
      return;
    }
    const server = this.mcpServer.createServer(() => this.version++);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      enableDnsRebindingProtection: true,
      allowedHosts: [`127.0.0.1:${port()}`, `localhost:${port()}`],
    });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }

  /** { version, mcpUrl }: version changes when an AI tool wrote something. */
  @Get('changes')
  changes() {
    return { version: this.version, mcpUrl: `http://127.0.0.1:${port()}/mcp` };
  }
}
