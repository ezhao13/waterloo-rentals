import { createHash, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

import type { ErrorRequestHandler, RequestHandler } from 'express';
import { pinoHttp } from 'pino-http';

import type { AppDeps } from '../deps.js';
import type { RateLimitRule } from '../redis/rate-limit.js';
import { securityHeaders } from './security-headers.js';

const REQUEST_ID = /^[\w:.-]{1,128}$/;

/** JSON request logs with a request id; never logs query strings or headers. */
export function requestLogger(deps: AppDeps): RequestHandler {
  return pinoHttp({
    logger: deps.logger,
    genReqId(req, res) {
      const fromVercel = req.headers['x-vercel-id'];
      const id =
        typeof fromVercel === 'string' && REQUEST_ID.test(fromVercel) ? fromVercel : randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    serializers: {
      req: (req: IncomingMessage & { id?: unknown }) => ({
        id: req.id,
        method: req.method,
        path: (req.url ?? '').split('?')[0],
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
    customLogLevel: (_req, res, error) =>
      error || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
    autoLogging: { ignore: (req) => req.url === '/api/health' },
  });
}

export function applySecurityHeaders(deps: AppDeps): RequestHandler {
  const headers = securityHeaders({ secure: deps.config.session.secureCookies });
  return (req, res, next) => {
    // GraphiQL (development only) loads its UI from a CDN.
    const graphiql = deps.config.env === 'development' && req.path.startsWith('/api/graphql');
    for (const [name, value] of Object.entries(headers)) {
      if (graphiql && name === 'Content-Security-Policy') continue;
      res.setHeader(name, value);
    }
    next();
  };
}

/**
 * Identities for rate limits. IPs are hashed so raw addresses never reach Redis.
 * The session middleware (auth) sets `clientKey` to `user:<id>` for signed-in users.
 */
export const identifyClient: RequestHandler = (req, _res, next) => {
  const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
  req.ipKey = `ip:${createHash('sha256').update(`wr-rate-limit:${ip}`).digest('hex').slice(0, 32)}`;
  req.clientKey = req.ipKey;
  req.viewer = null;
  req.sessionId = null;
  next();
};

/**
 * Express-level limiter, keyed by client address because it runs before the
 * session is loaded (so floods are turned away without touching the database).
 * Responds 429 in the GraphQL error shape.
 */
export function rateLimit(deps: AppDeps, rule: RateLimitRule): RequestHandler {
  return async (req, res, next) => {
    const result = await deps.limiter.hit(rule, req.ipKey);
    if (result.allowed) {
      next();
      return;
    }
    const retryAfterSeconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
    res
      .status(429)
      .set('Retry-After', String(retryAfterSeconds))
      .json({
        errors: [
          {
            message: `Too many requests. Try again in ${retryAfterSeconds}s.`,
            extensions: { code: 'RATE_LIMITED', retryAfterSeconds },
          },
        ],
      });
  };
}

/**
 * POST bodies must be JSON, the only kind the web app sends. Anything else would reach
 * Yoga's own body parsers, which have none of express.json's size limit, and some
 * types (application/graphql, forms) are ones a browser can send cross-site.
 */
export const requireJsonBody: RequestHandler = (req, res, next) => {
  if (req.method !== 'POST' || req.is('application/json')) {
    next();
    return;
  }
  res.status(415).json({ error: 'unsupported_media_type' });
};

export const apiNotFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'not_found' });
};

export function errorHandler(deps: AppDeps): ErrorRequestHandler {
  return (error: unknown, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const status = (error as { status?: unknown }).status;
    // Client errors from body parsers (413 too large, 400 malformed JSON).
    if (typeof status === 'number' && status >= 400 && status < 500) {
      res.status(status).json({ error: status === 413 ? 'payload_too_large' : 'bad_request' });
      return;
    }
    (req.log ?? deps.logger).error({ err: error }, 'unhandled request error');
    res.status(500).json({ error: 'internal_error', requestId: req.id });
  };
}
