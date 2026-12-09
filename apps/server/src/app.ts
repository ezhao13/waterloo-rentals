import express, { type Express, type RequestHandler } from 'express';
import path from 'node:path';

import { loadSession } from './auth/middleware.js';
import { AUTH_MOUNT, createAuthRouter } from './auth/routes.js';
import type { AppDeps } from './deps.js';
import { createGraphQLHandler, GRAPHQL_BODY_LIMIT_BYTES, GRAPHQL_PATH } from './graphql/yoga.js';
import { health } from './http/health.js';
import { stripeWebhook } from './modules/bookings/webhook.js';
import {
  apiNotFound,
  applySecurityHeaders,
  errorHandler,
  identifyClient,
  rateLimit,
  requestLogger,
  requireJsonBody,
} from './http/middleware.js';

/**
 * The whole HTTP surface. Used unchanged by the local server (index.ts), the
 * Docker image and the Vercel function (vercel.ts).
 */
export function createApp(deps: AppDeps, webRoot?: string): Express {
  const { config } = deps;
  const yoga = createGraphQLHandler(deps);
  // Calling the adapter handles the request and writes the response. It reads
  // Express's pre-parsed req.body and req.originalUrl, and puts { req, res } in
  // the server context.
  const graphql: RequestHandler = (req, res, next) => {
    Promise.resolve(yoga(req, res)).catch(next);
  };
  const app = express();
  app.disable('x-powered-by');
  // On Vercel, X-Forwarded-For is set by Vercel's edge and contains only the
  // client IP. Locally, only the Vite dev proxy (loopback) is trusted.
  app.set('trust proxy', config.onVercel ? 1 : 'loopback');

  app.use(requestLogger(deps));
  app.use(applySecurityHeaders(deps));
  app.use(identifyClient);

  app.get('/api/health', health(deps));
  app.post(
    '/api/stripe/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    stripeWebhook(deps),
  );

  app.use(AUTH_MOUNT, createAuthRouter(deps));

  app.use(
    GRAPHQL_PATH,
    // Per client address first, so floods never reach the session lookup.
    rateLimit(deps, {
      name: 'graphql',
      limit: config.rateLimits.graphqlPerMinute,
      windowMs: 60_000,
    }),
    requireJsonBody,
    loadSession(deps),
    express.json({ limit: GRAPHQL_BODY_LIMIT_BYTES }),
    graphql,
  );

  app.use('/api', apiNotFound);
  if (webRoot) {
    const root = path.resolve(webRoot);
    app.use(express.static(root, { index: false, dotfiles: 'deny' }));
    app.get(/^\/(?!assets(?:\/|$))[^.]*$/, (_req, res) =>
      res.sendFile(path.join(root, 'index.html')),
    );
  }
  app.use(errorHandler(deps));
  return app;
}
