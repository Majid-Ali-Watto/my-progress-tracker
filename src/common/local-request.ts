import type { INestApplication } from '@nestjs/common';
import type { IncomingHttpHeaders } from 'node:http';
import type { RequestHandler } from 'express';

/** The port the API listens on (the same value the Electron main process uses). */
export const apiPort = () => Number(process.env.PORT ?? 47821);

/**
 * Host values a local client may send. Anything else is a name a web page resolved to 127.0.0.1
 * (DNS rebinding), so it is refused.
 */
export const allowedHosts = (port = apiPort()) => [
  `127.0.0.1:${port}`,
  `localhost:${port}`,
];

/** Browsers send an Origin header on cross-origin requests; local AI tools and Electron's main process do not. */
export const isBrowserRequest = (headers: IncomingHttpHeaders) =>
  headers.origin !== undefined;

/**
 * Refuses requests a web page could make: a Host outside the allowlist, or any Origin header.
 * Used by /mcp (before its own bearer check) and, globally, by every REST route.
 */
export function localRequestGuard(port = apiPort()): RequestHandler {
  const hosts = allowedHosts(port);
  return (req, res, next) => {
    if (!hosts.includes((req.headers.host ?? '').toLowerCase())) {
      res
        .status(403)
        .json({ statusCode: 403, message: 'Host header not allowed' });
      return;
    }
    if (isBrowserRequest(req.headers)) {
      res
        .status(403)
        .json({ statusCode: 403, message: 'Browser requests are not allowed' });
      return;
    }
    next();
  };
}

/** Installs the guard on the whole Nest app (every route, before Nest's own handling). */
export function useLocalRequestGuard(app: INestApplication, port = apiPort()) {
  app.use(localRequestGuard(port));
}
