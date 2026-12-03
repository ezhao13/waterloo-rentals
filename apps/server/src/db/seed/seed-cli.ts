/**
 * `npm run db:seed` — loads the demo landlords and listings into DATABASE_URL_UNPOOLED
 * (or DATABASE_URL), then embeds them when OPENAI_API_KEY is set. Safe to re-run:
 * it updates the same rows and moves every lease term to the next matching start.
 */
import { todayInWaterloo } from '@wr/shared';

import { getConfig } from '../../config/env.js';
import { backfillEmbeddings } from '../../modules/search/backfill.js';
import { createOpenAIEmbedder } from '../../modules/search/embeddings.js';
import { bumpListingsVersion, withScriptDb } from './cli-support.js';
import { seedDemoData } from './seed.js';

const config = getConfig();
const now = new Date();
const today = todayInWaterloo(now);

await withScriptDb(config, async (db) => {
  const seeded = await seedDemoData(db, { today, now });
  console.log(
    `Seeded ${seeded.listings} listings from ${seeded.landlords} demo landlords (terms from ${today}); ` +
      `${seeded.reserved} shown as reserved.`,
  );

  if (!config.openai) {
    console.log(
      'OPENAI_API_KEY is not set, so listings were saved without embeddings and search ' +
        'will use keyword mode. Add a key to .env and run `npm run db:embed`.',
    );
    return;
  }
  const embedded = await backfillEmbeddings(db, createOpenAIEmbedder(config.openai), {
    log: (message) => console.log(message),
  });
  console.log(`Embeddings: ${embedded.embedded} written, ${embedded.upToDate} already up to date.`);
});

if (await bumpListingsVersion(config)) console.log('Cleared cached search results.');
