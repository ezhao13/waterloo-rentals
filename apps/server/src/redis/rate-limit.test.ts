import { pino } from 'pino';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { MemoryCache } from './cache.js';
import {
  MemoryRateLimiter,
  ResilientRateLimiter,
  type RateLimitRule,
  type RateLimiter,
} from './rate-limit.js';

const RULE: RateLimitRule = { name: 'test', limit: 3, windowMs: 60_000 };
const silent = pino({ level: 'silent' });

function clock(start = 1_000_000) {
  let now = start;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

describe('MemoryRateLimiter', () => {
  it('allows up to the limit, then reports when the oldest hit expires', async () => {
    const c = clock();
    const limiter = new MemoryRateLimiter(c.now);
    expect(await limiter.hit(RULE, 'a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    c.advance(10_000);
    await limiter.hit(RULE, 'a');
    await limiter.hit(RULE, 'a');
    c.advance(5_000);
    expect(await limiter.hit(RULE, 'a')).toEqual({
      allowed: false,
      remaining: 0,
      retryAfterMs: 45_000,
    });
  });

  it('slides: a slot frees up exactly when the oldest hit leaves the window', async () => {
    const c = clock();
    const limiter = new MemoryRateLimiter(c.now);
    for (let i = 0; i < 3; i++) await limiter.hit(RULE, 'a');
    c.advance(59_999);
    expect((await limiter.hit(RULE, 'a')).allowed).toBe(false);
    c.advance(1);
    expect((await limiter.hit(RULE, 'a')).allowed).toBe(true);
  });

  it('does not count denied attempts against the window', async () => {
    const c = clock();
    const limiter = new MemoryRateLimiter(c.now);
    for (let i = 0; i < 10; i++) await limiter.hit(RULE, 'a');
    c.advance(60_000);
    expect(await limiter.hit(RULE, 'a')).toMatchObject({ allowed: true, remaining: 2 });
  });

  it('keeps identities and rules independent', async () => {
    const limiter = new MemoryRateLimiter();
    for (let i = 0; i < 3; i++) await limiter.hit(RULE, 'a');
    expect((await limiter.hit(RULE, 'b')).allowed).toBe(true);
    expect((await limiter.hit({ ...RULE, name: 'other' }, 'a')).allowed).toBe(true);
  });
});

describe('ResilientRateLimiter', () => {
  it('falls back to the in-memory limiter when the primary throws', async () => {
    const broken: RateLimiter = { hit: () => Promise.reject(new Error('ECONNREFUSED')) };
    const limiter = new ResilientRateLimiter(broken, new MemoryRateLimiter(), silent);
    const results = [];
    for (let i = 0; i < 4; i++) results.push((await limiter.hit(RULE, 'a')).allowed);
    expect(results).toEqual([true, true, true, false]);
  });
});

describe('MemoryCache', () => {
  const Schema = z.object({ n: z.number() });

  it('expires entries after their TTL', async () => {
    const c = clock();
    const cache = new MemoryCache(c.now);
    await cache.set('k', { n: 1 }, 10);
    expect(await cache.get('k', Schema)).toEqual({ n: 1 });
    c.advance(10_000);
    expect(await cache.get('k', Schema)).toBeUndefined();
  });

  it('treats values that fail the schema as misses', async () => {
    const cache = new MemoryCache();
    await cache.set('k', { n: 'not a number' }, 10);
    expect(await cache.get('k', Schema)).toBeUndefined();
  });

  it('tracks version counters', async () => {
    const cache = new MemoryCache();
    expect(await cache.version('listings')).toBe(0);
    await cache.bumpVersion('listings');
    expect(await cache.version('listings')).toBe(1);
  });
});
