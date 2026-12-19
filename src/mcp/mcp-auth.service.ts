import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { ensureMcpToken, isBearerAuthorized } from './mcp-token';

export const MCP_TOKEN_FILE = Symbol('MCP_TOKEN_FILE');

/**
 * Bearer-token check for /mcp. The token is read from its file on every request, so
 * "Regenerate token" in the desktop app takes effect at once without a restart.
 */
@Injectable()
export class McpAuthService implements OnModuleInit {
  constructor(@Inject(MCP_TOKEN_FILE) private readonly tokenFile: string) {}

  onModuleInit(): void {
    ensureMcpToken(this.tokenFile);
  }

  isAuthorized(authorization: string | undefined): boolean {
    return isBearerAuthorized(authorization, ensureMcpToken(this.tokenFile));
  }
}
