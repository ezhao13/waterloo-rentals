import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

import { Redis } from 'ioredis';
import { pino } from 'pino';
import { afterAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { RedisCache } from '../../src/redis/cache.js';
import {
  MemoryRateLimiter,
  RedisRateLimiter,
  ResilientRateLimiter,
} from '../../src/redis/rate-limit.js';

const silent = pino({ level: 'silent' });
const url = process.env.TEST_REDIS_URL ?? 'redis://localhost:6379';
const prefix = `test:${randomBytes(4).toString('hex')}:`;
const redis = new Redis(url, { maxRetriesPerRequest: 1 });

afterAll(async () => {
  const keys = await redis.keys(`${prefix}*`);
  if (keys.length) await redis.del(...keys);
  await redis.quit();
});

describe('RedisRateLimiter', () => {
  const limiter = new RedisRateLimiter(redis, prefix);

  it('enforces the limit and sets a TTL on the window key', async () => {
    const rule = { name: 'basic', limit: 2, windowMs: 60_000 };
    const results = [];
    for (let i = 0; i < 3; i++) results.push(await limiter.hit(rule, 'user-1'));
    expect(results.map((r) => r.allowed)).toEqual([true, true, false]);
    expect(results[1]?.remaining).toBe(0);
    expect(results[2]?.retryAfterMs).toBeGreaterThan(59_000);
    expect(results[2]?.retryAfterMs).toBeLessThanOrEqual(60_000);
    const ttl = await redis.pttl(`${prefix}rl:basic:user-1`);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(60_000);
  });

  it('admits exactly `limit` of many concurrent requests', async () => {
    const rule = { name: 'burst', limit: 10, windowMs: 60_000 };
    const results = await Promise.all(
      Array.from({ length: 60 }, () => limiter.hit(rule, 'user-2')),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(10);
  });

  it('frees slots as the window slides', async () => {
    const rule = { name: 'slide', limit: 1, windowMs: 300 };
    expect((await limiter.hit(rule, 'user-3')).allowed).toBe(true);
    expect((await limiter.hit(rule, 'user-3')).allowed).toBe(false);
    await sleep(350);
    expect((await limiter.hit(rule, 'user-3')).allowed).toBe(true);
  });
});

describe('RedisCache', () => {
  const cache = new RedisCache(redis, prefix, silent);
  const Schema = z.object({ ids: z.array(z.string()) });

  it('round-trips JSON with a TTL', async () => {
    await cache.set('search:a', { ids: ['x', 'y'] }, 30);
    expect(await cache.get('search:a', Schema)).toEqual({ ids: ['x', 'y'] });
    const ttl = await redis.ttl(`${prefix}search:a`);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(30);
  });

  it('treats malformed or unexpected entries as misses', async () => {
    await redis.set(`${prefix}search:bad-json`, '{not json');
    await redis.set(`${prefix}search:bad-shape`, JSON.stringify({ ids: [1, 2] }));
    expect(await cache.get('search:bad-json', Schema)).toBeUndefined();
    expect(await cache.get('search:bad-shape', Schema)).toBeUndefined();
  });

  it('bumps version counters', async () => {
    expect(await cache.version('listings')).toBe(0);
    await cache.bumpVersion('listings');
    await cache.bumpVersion('listings');
    expect(await cache.version('listings')).toBe(2);
  });
});

describe('when Redis is unreachable', () => {
  // Nothing listens on this port; commands fail fast instead of hanging.
  const dead = new Redis('redis://127.0.0.1:6399', {
    maxRetriesPerRequest: 0,
    connectTimeout: 300,
    commandTimeout: 300,
    retryStrategy: () => null,
    lazyConnect: true,
  });
  dead.on('error', () => {});
  afterAll(() => dead.disconnect());

  it('the cache degrades to misses and an unknown version', async () => {
    const cache = new RedisCache(dead, prefix, silent);
    await expect(cache.set('k', { ids: [] }, 10)).resolves.toBeUndefined();
    expect(await cache.get('k', z.object({ ids: z.array(z.string()) }))).toBeUndefined();
    expect(await cache.version('listings')).toBeNull();
  });

  it('the limiter keeps enforcing limits from memory', async () => {
    const limiter = new ResilientRateLimiter(
      new RedisRateLimiter(dead, prefix),
      new MemoryRateLimiter(),
      silent,
    );
    const rule = { name: 'outage', limit: 2, windowMs: 60_000 };
    const allowed = [];
    for (let i = 0; i < 3; i++) allowed.push((await limiter.hit(rule, 'user-4')).allowed);
    expect(allowed).toEqual([true, true, false]);
  });
});
