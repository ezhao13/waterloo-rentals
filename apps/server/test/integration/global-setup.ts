import { runMigrations } from '../../src/db/migrate.js';
import { TEMPLATE_DB, TEST_DB_PREFIX, urlFor, withAdmin } from '../helpers/test-db.js';

async function dropTestDatabases(): Promise<void> {
  await withAdmin(async (admin) => {
    const { rows } = await admin.query<{ datname: string }>(
      `SELECT datname FROM pg_database WHERE starts_with(datname, $1)`,
      [TEST_DB_PREFIX],
    );
    for (const { datname } of rows) {
      await admin.query(`DROP DATABASE IF EXISTS ${datname} WITH (FORCE)`);
    }
  });
}

/** Migrates a template database once; each test file clones it. */
export default async function setup(): Promise<() => Promise<void>> {
  await dropTestDatabases(); // leftovers from an interrupted run
  await withAdmin((admin) => admin.query(`CREATE DATABASE ${TEMPLATE_DB}`));
  await runMigrations(urlFor(TEMPLATE_DB));
  // No sessions may be connected to a template while it is cloned; this also
  // keeps autovacuum out of it.
  await withAdmin((admin) =>
    admin.query(`ALTER DATABASE ${TEMPLATE_DB} WITH ALLOW_CONNECTIONS false`),
  );
  return dropTestDatabases;
}
