import type { Redis } from 'ioredis';
import type { z } from 'zod';

import type { Logger } from '../logger.js';

/**
 * A small JSON cache. Every read is validated against a Zod schema, so a stale
 * entry from an older deploy (or anything else unexpected) is treated as a miss
 * rather than trusted. Failures never throw: a broken cache is just a slow cache.
 */
export interface Cache {
  get<T>(key: string, schema: z.ZodType<T>): Promise<T | undefined>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  /**
   * Current value of a version counter (0 if never bumped), or null when it
   * can't be read. Callers must not cache anything under an unknown version.
   */
  version(name: string): Promise<number | null>;
  /** Advances a version counter so every key built from it misses. */
  bumpVersion(name: string): Promise<void>;
}

function decode<T>(raw: string | null | undefined, schema: z.ZodType<T>): T | undefined {
  if (raw == null) return undefined;
  try {
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export class RedisCache implements Cache {
  constructor(
    private readonly redis: Redis,
    private readonly keyPrefix: string,
    private readonly logger: Logger,
  ) {}

  #key(key: string) {
    return `${this.keyPrefix}${key}`;
  }

  #warn(op: string, error: unknown) {
    this.logger.warn({ op, err: { message: (error as Error).message } }, 'cache operation failed');
  }

  async get<T>(key: string, schema: z.ZodType<T>): Promise<T | undefined> {
    try {
      return decode(await this.redis.get(this.#key(key)), schema);
    } catch (error) {
      this.#warn('get', error);
      return undefined;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    try {
      await this.redis.set(this.#key(key), JSON.stringify(value), 'EX', ttlSeconds);
    } catch (error) {
      this.#warn('set', error);
    }
  }

  async version(name: string): Promise<number | null> {
    try {
      return Number((await this.redis.get(this.#key(`version:${name}`))) ?? 0);
    } catch (error) {
      this.#warn('version', error);
      return null;
    }
  }

  async bumpVersion(name: string): Promise<void> {
    try {
      await this.redis.incr(this.#key(`version:${name}`));
    } catch (error) {
      this.#warn('bumpVersion', error);
    }
  }
}

/** In-process cache for local development without Redis, and for unit tests. */
export class MemoryCache implements Cache {
  readonly #entries = new Map<string, { value: string; expiresAt: number }>();
  readonly #versions = new Map<string, number>();

  constructor(private readonly now: () => number = Date.now) {}

  #live(key: string) {
    const entry = this.#entries.get(key);
    if (entry && entry.expiresAt <= this.now()) {
      this.#entries.delete(key);
      return undefined;
    }
    return entry;
  }

  get<T>(key: string, schema: z.ZodType<T>): Promise<T | undefined> {
    return Promise.resolve(decode(this.#live(key)?.value, schema));
  }

  set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (this.#entries.size > 10_000) this.#entries.clear();
    this.#entries.set(key, {
      value: JSON.stringify(value),
      expiresAt: this.now() + ttlSeconds * 1000,
    });
    return Promise.resolve();
  }

  version(name: string): Promise<number | null> {
    return Promise.resolve(this.#versions.get(name) ?? 0);
  }

  bumpVersion(name: string): Promise<void> {
    this.#versions.set(name, (this.#versions.get(name) ?? 0) + 1);
    return Promise.resolve();
  }
}
