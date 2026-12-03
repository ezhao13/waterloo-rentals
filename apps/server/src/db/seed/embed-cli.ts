/**
 * `npm run db:embed` — embeds every listing whose text changed since it was last
 * embedded (or that never was), using OPENAI_EMBEDDING_MODEL. Unchanged listings
 * are skipped, so re-running costs nothing.
 */
import { getConfig } from '../../config/env.js';
import { backfillEmbeddings } from '../../modules/search/backfill.js';
import { createOpenAIEmbedder } from '../../modules/search/embeddings.js';
import { bumpListingsVersion, withScriptDb } from './cli-support.js';

const config = getConfig();
if (!config.openai) {
  console.error('OPENAI_API_KEY is not set. Add it to .env first (see docs/SETUP.md).');
  process.exit(1);
}
const openai = config.openai;

const result = await withScriptDb(config, (db) =>
  backfillEmbeddings(db, createOpenAIEmbedder(openai), { log: (message) => console.log(message) }),
);
console.log(`Embeddings: ${result.embedded} written, ${result.upToDate} already up to date.`);
if (result.embedded > 0 && (await bumpListingsVersion(config))) {
  console.log('Cleared cached search results.');
}
