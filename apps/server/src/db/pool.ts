import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';

import type { Database } from './types.js';

const { builtins } = pg.types;

/**
 * Per-pool type parsers (no global mutation of pg.types):
 *  - numeric → number   (bathrooms; values are small and exact in a double)
 *  - int8 → number      (count(*) results; far below 2^53 here)
 *  - date → string      ("YYYY-MM-DD"; avoids time-zone shifts from JS Date)
 */
const TEXT_PARSERS = new Map<number, (value: string) => unknown>([
  [builtins.NUMERIC, (v) => Number.parseFloat(v)],
  [builtins.INT8, (v) => Number.parseInt(v, 10)],
  [builtins.DATE, (v) => v],
]);

type Parser = (value: string) => unknown;

const typeOverrides = {
  getTypeParser(oid: number, format?: 'text' | 'binary'): Parser {
    const custom = format === 'binary' ? undefined : TEXT_PARSERS.get(oid);
    return custom ?? (pg.types.getTypeParser(oid, format ?? 'text') as Parser);
  },
};

export interface PoolOptions {
  /** Upper bound on connections held by this process. */
  max?: number;
}

export function createPool(connectionString: string, options: PoolOptions = {}): pg.Pool {
  return new pg.Pool({
    connectionString,
    max: options.max ?? 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    types: typeOverrides,
  });
}

export function createDb(pool: pg.Pool): Kysely<Database> {
  return new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
}

export type Db = Kysely<Database>;
