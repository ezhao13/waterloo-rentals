import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';

import pg from 'pg';

/**
 * Forward-only SQL migrations. Each file in migrations/ runs once, inside its own
 * transaction, while holding a session advisory lock so two deploys can't race.
 * Use the direct (unpooled) connection string: advisory locks need a real session.
 *
 * The bundled server copies migrations/ next to its output, so the same relative
 * URL works from src/db/migrate.ts (tsx) and from dist/*.mjs (esbuild).
 */
export const DEFAULT_MIGRATIONS_DIR = new URL('./migrations/', import.meta.url);

const LOCK_KEY = 7_340_912; // arbitrary, stable

export interface Migration {
  version: string;
  sql: string;
  checksum: string;
}

export async function loadMigrations(dir: URL = DEFAULT_MIGRATIONS_DIR): Promise<Migration[]> {
  const files = (await readdir(dir)).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
  return Promise.all(
    files.map(async (file) => {
      const sql = (await readFile(new URL(file, dir), 'utf8')).replace(/\r\n/g, '\n');
      return {
        version: file.replace(/\.sql$/, ''),
        sql,
        checksum: createHash('sha256').update(sql).digest('hex'),
      };
    }),
  );
}

export interface MigrateResult {
  applied: string[];
  alreadyApplied: string[];
}

export async function runMigrations(
  connectionString: string,
  options: { dir?: URL; log?: (message: string) => void } = {},
): Promise<MigrateResult> {
  const log = options.log ?? (() => {});
  const migrations = await loadMigrations(options.dir);
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version    text PRIMARY KEY,
        checksum   text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    const { rows } = await client.query<{ version: string; checksum: string }>(
      'SELECT version, checksum FROM schema_migrations',
    );
    const done = new Map(rows.map((r) => [r.version, r.checksum]));

    const result: MigrateResult = { applied: [], alreadyApplied: [] };
    for (const migration of migrations) {
      const previous = done.get(migration.version);
      if (previous !== undefined) {
        if (previous !== migration.checksum) {
          throw new Error(
            `Migration ${migration.version} was edited after it was applied. ` +
              'Applied migrations are immutable; add a new migration instead.',
          );
        }
        result.alreadyApplied.push(migration.version);
        continue;
      }
      log(`applying ${migration.version}`);
      await client.query('BEGIN');
      try {
        await client.query(migration.sql);
        await client.query('INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)', [
          migration.version,
          migration.checksum,
        ]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${migration.version} failed`, { cause: error });
      }
      result.applied.push(migration.version);
    }
    return result;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {});
    await client.end();
  }
}
