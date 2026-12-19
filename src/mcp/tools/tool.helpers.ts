import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { z } from 'zod';

/** A tool result: the data as pretty JSON text. */
export const json = (data: unknown) => ({
  content: [
    { type: 'text' as const, text: JSON.stringify(data ?? null, null, 2) },
  ],
});

export type ToolResult = ReturnType<typeof json>;

/** What each feature's tools register with: the server, and `write` to wrap a change (it notifies the app). */
export interface ToolContext {
  server: McpServer;
  write: <T>(work: () => Promise<T>) => Promise<ToolResult>;
}

/** Run the same class-validator rules the REST API applies, so MCP can't store what the UI couldn't. */
export async function checked<T extends object>(
  cls: new () => T,
  input: object,
): Promise<T> {
  const dto = plainToInstance(cls, input);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  if (errors.length) {
    const messages = errors.flatMap((e) => Object.values(e.constraints ?? {}));
    throw new Error(`Invalid input: ${messages.join('; ')}`);
  }
  return dto;
}

/** Drop undefined keys (zod leaves optional fields as undefined). */
export const defined = (o: object) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** Every field optional (for update tools). */
export function partial<T extends z.ZodRawShape>(shape: T) {
  return Object.fromEntries(
    Object.entries(shape).map(([k, v]) => [k, v.optional()]),
  ) as {
    [K in keyof T]: z.ZodOptional<T[K]>;
  };
}

export const date = z.string().describe('YYYY-MM-DD');
export const id = z.number().int().positive();

export const READ = { readOnlyHint: true, openWorldHint: false };
export const WRITE = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: false,
};
export const DELETE = {
  readOnlyHint: false,
  destructiveHint: true,
  openWorldHint: false,
};
