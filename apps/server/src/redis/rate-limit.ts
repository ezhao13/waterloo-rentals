import { randomUUID } from 'node:crypto';

import type { Redis } from 'ioredis';

import type { Logger } from '../logger.js';

export interface RateLimitRule {
  /** Short stable name, used in the key: "ai-minute", "auth", … */
  name: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  /** 0 when allowed; otherwise how long until the oldest hit leaves the window. */
  retryAfterMs: number;
}

export interface RateLimiter {
  hit(rule: RateLimitRule, identity: string): Promise<RateLimitResult>;
}

/**
 * Sliding-window log. Each allowed hit is a member of a sorted set scored by
 * Redis server time, so the window is exact and clock skew between serverless
 * instances doesn't matter. Trim, count, add and expire run as one atomic script,
 * so concurrent requests can't both take the last slot.
 */
const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local window = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local count = redis.call('ZCARD', key)
if count < limit then
  redis.call('ZADD', key, now, ARGV[3])
  redis.call('PEXPIRE', key, window)
  return {1, limit - count - 1, 0}
end
local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
local retry = window - (now - tonumber(oldest[2]))
if retry < 1 then retry = 1 end
return {0, 0, retry}
`;

type SlidingWindowReply = [allowed: number, remaining: number, retryAfterMs: number];
interface RedisWithLimiter extends Redis {
  wrSlidingWindow(
    key: string,
    windowMs: number,
    limit: number,
    member: string,
  ): Promise<SlidingWindowReply>;
}

export class RedisRateLimiter implements RateLimiter {
  readonly #redis: RedisWithLimiter;

  constructor(
    redis: Redis,
    private readonly keyPrefix: string,
  ) {
    if (!('wrSlidingWindow' in redis)) {
      redis.defineCommand('wrSlidingWindow', { numberOfKeys: 1, lua: SLIDING_WINDOW_LUA });
    }
    this.#redis = redis as RedisWithLimiter;
  }

  async hit(rule: RateLimitRule, identity: string): Promise<RateLimitResult> {
    const key = `${this.keyPrefix}rl:${rule.name}:${identity}`;
    const [allowed, remaining, retryAfterMs] = await this.#redis.wrSlidingWindow(
      key,
      rule.windowMs,
      rule.limit,
      randomUUID(),
    );
    return { allowed: allowed === 1, remaining, retryAfterMs };
  }
}

/** Same algorithm in process memory: local development and the Redis-down fallback. */
export class MemoryRateLimiter implements RateLimiter {
  readonly #hits = new Map<string, number[]>();

  constructor(private readonly now: () => number = Date.now) {}

  hit(rule: RateLimitRule, identity: string): Promise<RateLimitResult> {
    const key = `${rule.name}:${identity}`;
    const now = this.now();
    const hits = (this.#hits.get(key) ?? []).filter((at) => at > now - rule.windowMs);
    let result: RateLimitResult;
    if (hits.length < rule.limit) {
      hits.push(now);
      result = { allowed: true, remaining: rule.limit - hits.length, retryAfterMs: 0 };
    } else {
      const oldest = hits[0] ?? now;
      result = {
        allowed: false,
        remaining: 0,
        retryAfterMs: Math.max(1, rule.windowMs - (now - oldest)),
      };
    }
    if (hits.length) this.#hits.set(key, hits);
    else this.#hits.delete(key);
    if (this.#hits.size > 50_000) this.#sweep(now);
    return Promise.resolve(result);
  }

  /** Bound memory: drop keys with no hits inside a day. */
  #sweep(now: number): void {
    for (const [key, hits] of this.#hits) {
      if ((hits.at(-1) ?? 0) < now - 86_400_000) this.#hits.delete(key);
    }
  }
}

/**
 * Uses Redis and falls back to the in-memory limiter when Redis errors. The
 * fallback is per instance, so limits stay enforced (just less precisely) and
 * AI spend stays bounded during a Redis outage.
 */
export class ResilientRateLimiter implements RateLimiter {
  #lastWarning = 0;

  constructor(
    private readonly primary: RateLimiter,
    private readonly fallback: RateLimiter,
    private readonly logger: Logger,
  ) {}

  async hit(rule: RateLimitRule, identity: string): Promise<RateLimitResult> {
    try {
      return await this.primary.hit(rule, identity);
    } catch (error) {
      if (Date.now() - this.#lastWarning > 30_000) {
        this.#lastWarning = Date.now();
        this.logger.warn(
          { rule: rule.name, err: { message: (error as Error).message } },
          'rate limiter falling back to memory',
        );
      }
      return this.fallback.hit(rule, identity);
    }
  }
}
