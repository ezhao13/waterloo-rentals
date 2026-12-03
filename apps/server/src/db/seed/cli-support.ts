import type { Config } from '../../config/env.js';
import { createLogger } from '../../logger.js';
import { LISTINGS_VERSION } from '../../modules/listings/service.js';
import { RedisCache } from '../../redis/cache.js';
import { createRedis } from '../../redis/client.js';
import { createDb, createPool, type Db } from '../pool.js';

/** A short-lived connection on the direct (unpooled) URL, as migrations use. */
export async function withScriptDb<T>(config: Config, run: (db: Db) => Promise<T>): Promise<T> {
  const pool = createPool(config.database.migrationUrl, { max: 2 });
  const db = createDb(pool);
  try {
    return await run(db);
  } finally {
    await db.destroy();
  }
}

/**
 * Makes running servers drop cached search results, which are keyed by this
 * version. Without Redis there is nothing shared to invalidate.
 */
export async function bumpListingsVersion(config: Config): Promise<boolean> {
  if (!config.redis.url) return false;
  const logger = createLogger(config);
  const redis = createRedis(config.redis.url, logger);
  try {
    await new RedisCache(redis, config.redis.keyPrefix, logger).bumpVersion(LISTINGS_VERSION);
    return true;
  } finally {
    redis.disconnect();
  }
}
