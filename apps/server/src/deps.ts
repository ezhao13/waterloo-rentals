import type { Redis } from 'ioredis';
import type pg from 'pg';

import type { Config } from './config/env.js';
import { createDb, createPool, type Db } from './db/pool.js';
import { createLogger, type Logger } from './logger.js';
import { MemoryCache, RedisCache, type Cache } from './redis/cache.js';
import { createRedis } from './redis/client.js';
import {
  MemoryRateLimiter,
  RedisRateLimiter,
  ResilientRateLimiter,
  type RateLimiter,
} from './redis/rate-limit.js';

/**
 * Everything the app needs from the outside world, built once per process and
 * passed down explicitly (no module-level singletons), so tests can swap parts.
 */
export interface AppDeps {
  config: Config;
  logger: Logger;
  pool: pg.Pool;
  db: Db;
  redis: Redis | null;
  cache: Cache;
  limiter: RateLimiter;
  now: () => Date;
}

export function createDeps(config: Config, overrides: Partial<AppDeps> = {}): AppDeps {
  const logger = overrides.logger ?? createLogger(config);
  const pool = overrides.pool ?? createPool(config.database.url);
  const db = overrides.db ?? createDb(pool);
  const redis =
    overrides.redis !== undefined
      ? overrides.redis
      : config.redis.url
        ? createRedis(config.redis.url, logger)
        : null;
  const prefix = config.redis.keyPrefix;
  const memoryLimiter = new MemoryRateLimiter();
  return {
    config,
    logger,
    pool,
    db,
    redis,
    cache: overrides.cache ?? (redis ? new RedisCache(redis, prefix, logger) : new MemoryCache()),
    limiter:
      overrides.limiter ??
      (redis
        ? new ResilientRateLimiter(new RedisRateLimiter(redis, prefix), memoryLimiter, logger)
        : memoryLimiter),
    now: overrides.now ?? (() => new Date()),
  };
}

export async function closeDeps(deps: AppDeps): Promise<void> {
  await deps.db.destroy();
  if (!deps.pool.ending) await deps.pool.end();
  if (deps.redis && deps.redis.status !== 'end') await deps.redis.quit().catch(() => {});
}
