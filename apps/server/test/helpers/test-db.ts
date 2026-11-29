import { randomBytes } from 'node:crypto';

import pg from 'pg';

import { createDb, createPool, type Db } from '../../src/db/pool.js';

/**
 * Integration tests get a private database per test file, cloned from a template
 * that global-setup migrates once. Cloning takes ~100 ms, so files run in
 * parallel without sharing state.
 */
export const TEST_DB_PREFIX = 'wr_test_';
export const TEMPLATE_DB = `${TEST_DB_PREFIX}template`;

/** Connection to the server's maintenance database (needs CREATE DATABASE rights). */
export function adminUrl(): string {
  return process.env.TEST_DATABASE_URL ?? 'postgres://wr:wr@localhost:5432/postgres';
}

export function urlFor(database: string): string {
  const url = new URL(adminUrl());
  url.pathname = `/${database}`;
  return url.toString();
}

export async function withAdmin<T>(fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: adminUrl() });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

export interface TestDatabase {
  url: string;
  pool: pg.Pool;
  db: Db;
  close: () => Promise<void>;
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const name = `${TEST_DB_PREFIX}${randomBytes(6).toString('hex')}`;
  await withAdmin((admin) => admin.query(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE_DB}`));
  const url = urlFor(name);
  const pool = createPool(url, { max: 10 });
  const db = createDb(pool);
  return {
    url,
    pool,
    db,
    close: async () => {
      // Kysely only ends the pool if it ran a query, so end it here when it didn't.
      await db.destroy();
      if (!pool.ending) await pool.end();
      await dropDatabase(name);
    },
  };
}

/**
 * pool.end() resolves before its sockets finish closing, and force-terminating a
 * closing connection surfaces as an uncaught error in the test worker. So let
 * DROP DATABASE wait for sessions to exit (it waits up to 5 s itself) and force
 * the drop only as a last resort.
 */
export async function dropDatabase(name: string): Promise<void> {
  await withAdmin(async (admin) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await admin.query(`DROP DATABASE IF EXISTS ${name}`);
        return;
      } catch (error) {
        if ((error as { code?: string }).code !== '55006') throw error; // object in use
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  });
}
