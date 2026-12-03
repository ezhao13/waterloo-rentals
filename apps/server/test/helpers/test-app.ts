import { randomBytes } from 'node:crypto';

import { Redis } from 'ioredis';
import { pino } from 'pino';
import supertest from 'supertest';

import { createApp } from '../../src/app.js';
import { createSession } from '../../src/auth/sessions.js';
import { parseEnv } from '../../src/config/env.js';
import { createDeps, type AppDeps } from '../../src/deps.js';
import { CSRF_HEADER } from '@wr/shared';

import { GRAPHQL_PATH } from '../../src/graphql/yoga.js';
import { createTestDatabase, type TestDatabase } from './test-db.js';

export interface GraphQLResult<TData> {
  data?: TData | null;
  errors?: Array<{
    message: string;
    extensions?: { code?: string; retryAfterSeconds?: number; [key: string]: unknown };
  }>;
}

/** Types a supertest response body as a GraphQL result. */
export function gqlBody<TData = Record<string, unknown>>(res: {
  body: unknown;
}): GraphQLResult<TData> {
  return res.body as GraphQLResult<TData>;
}

export interface TestApp {
  deps: AppDeps;
  request: ReturnType<typeof supertest>;
  database: TestDatabase;
  /** POSTs a GraphQL operation the way the SPA does. */
  graphql: (
    query: string,
    variables?: Record<string, unknown>,
    options?: { cookie?: string },
  ) => supertest.Test;
  /** Signs `userId` in directly (no OAuth) and returns the Cookie header value. */
  sessionCookie: (userId: string) => Promise<string>;
  close: () => Promise<void>;
}

/**
 * A real app wired to a private Postgres database and a unique Redis key prefix.
 * `env` overrides the test environment (e.g. NODE_ENV=production checks);
 * `overrides` replaces dependencies such as the clock.
 */
export async function createTestApp(
  env: Record<string, string> = {},
  overrides: Pick<Partial<AppDeps>, 'now'> = {},
): Promise<TestApp> {
  const database = await createTestDatabase();
  const prefix = `test:${randomBytes(4).toString('hex')}:`;
  const redisUrl = process.env.TEST_REDIS_URL ?? 'redis://localhost:6379';
  const config = parseEnv({
    NODE_ENV: 'test',
    APP_URL: 'http://localhost:4000',
    DATABASE_URL: database.url,
    REDIS_URL: redisUrl,
    REDIS_KEY_PREFIX: prefix,
    ENABLE_DEV_LOGIN: 'true',
    ...env,
  });
  const redis = new Redis(redisUrl, { maxRetriesPerRequest: 1 });
  const deps = createDeps(config, {
    logger: pino({ level: process.env.TEST_LOG_LEVEL ?? 'silent' }),
    pool: database.pool,
    db: database.db,
    redis,
    ...overrides,
  });
  const request = supertest(createApp(deps));
  return {
    deps,
    request,
    database,
    graphql: (query, variables, options = {}) => {
      const req = request
        .post(GRAPHQL_PATH)
        .set('Content-Type', 'application/json')
        .set(CSRF_HEADER, '1');
      if (options.cookie) req.set('Cookie', options.cookie);
      return req.send({ query, variables });
    },
    sessionCookie: async (userId) => {
      const { token } = await createSession(deps.db, userId, deps.now());
      return `${config.session.cookieName}=${token}`;
    },
    close: async () => {
      const keys = await redis.keys(`${prefix}*`);
      if (keys.length) await redis.del(...keys);
      await redis.quit();
      await database.close();
    },
  };
}
