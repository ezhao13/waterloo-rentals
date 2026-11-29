/** `npm run db:migrate` — applies pending migrations using DATABASE_URL_UNPOOLED (or DATABASE_URL). */
import { getConfig } from '../config/env.js';
import { runMigrations } from './migrate.js';

const config = getConfig();
const { applied, alreadyApplied } = await runMigrations(config.database.migrationUrl, {
  log: (message) => console.log(message),
});
console.log(
  applied.length
    ? `Applied ${applied.length} migration(s); ${alreadyApplied.length} already up to date.`
    : `Database is up to date (${alreadyApplied.length} migration(s)).`,
);
