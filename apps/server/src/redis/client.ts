import { Redis } from 'ioredis';

import type { Logger } from '../logger.js';

/**
 * One connection per process. Commands time out quickly so a slow or missing
 * Redis degrades the request (in-memory limits, cache misses) instead of
 * hanging it. On Upstash the URL is rediss://, which turns on TLS.
 */
export function createRedis(url: string, logger: Logger): Redis {
  const redis = new Redis(url, {
    connectTimeout: 3_000,
    commandTimeout: 750,
    maxRetriesPerRequest: 1,
    retryStrategy: (attempt) => Math.min(attempt * 250, 3_000),
  });
  let lastLogged = 0;
  redis.on('error', (error: Error) => {
    // ioredis emits an error per reconnect attempt; log at most every 30 s.
    if (Date.now() - lastLogged > 30_000) {
      lastLogged = Date.now();
      logger.warn({ err: { message: error.message } }, 'redis unavailable');
    }
  });
  return redis;
}
