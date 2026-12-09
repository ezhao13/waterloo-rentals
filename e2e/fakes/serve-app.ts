import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { todayInWaterloo } from '@wr/shared';
import { createApp } from '../../apps/server/src/app.js';
import { parseEnv } from '../../apps/server/src/config/env.js';
import { runMigrations } from '../../apps/server/src/db/migrate.js';
import { seedDemoData } from '../../apps/server/src/db/seed/seed.js';
import { closeDeps, createDeps } from '../../apps/server/src/deps.js';
import { backfillEmbeddings } from '../../apps/server/src/modules/search/backfill.js';
import { createOpenAIEmbedder } from '../../apps/server/src/modules/search/embeddings.js';
import { dropDatabase, urlFor, withAdmin } from '../../apps/server/test/helpers/test-db.js';
import {
  providerServer,
  LOCAL_OPENAI_KEY,
  LOCAL_STRIPE_KEY,
  LOCAL_WEBHOOK_SECRET,
} from './providers.js';

const appPort = Number(process.env.E2E_APP_PORT ?? 4189);
const providerPort = Number(process.env.E2E_PROVIDER_PORT ?? 4491);
const origin = 'http://127.0.0.1:' + appPort;
const provider = 'http://127.0.0.1:' + providerPort;
const name = 'wr_e2e_' + randomBytes(8).toString('hex');
const deps = createDeps(
  parseEnv({
    NODE_ENV: 'test',
    APP_URL: origin,
    DATABASE_URL: urlFor(name),
    REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://localhost:6379',
    REDIS_KEY_PREFIX: name + ':',
    OPENAI_API_KEY: LOCAL_OPENAI_KEY,
    OPENAI_BASE_URL: provider + '/v1',
    STRIPE_SECRET_KEY: LOCAL_STRIPE_KEY,
    STRIPE_API_BASE: provider,
    STRIPE_WEBHOOK_SECRET: LOCAL_WEBHOOK_SECRET,
    ENABLE_DEV_LOGIN: 'true',
    LOG_LEVEL: 'warn',
  }),
);
const fakes = providerServer({ webhookUrl: origin + '/api/stripe/webhook', appOrigin: origin });
let dbCreated = false;
let server: ReturnType<ReturnType<typeof createApp>['listen']> | undefined;
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  server?.close();
  server?.closeAllConnections();
  fakes.close();
  fakes.closeAllConnections();
  if (deps.redis) {
    const keys = await deps.redis.keys(name + ':*');
    if (keys.length) await deps.redis.del(...keys);
  }
  await closeDeps(deps);
  if (dbCreated) await dropDatabase(name);
}
for (const sig of ['SIGTERM', 'SIGINT'] as const)
  process.once(sig, () => {
    void close().then(() => process.exit(0));
  });
process.once('disconnect', () => void close());
process.on('message', (message) => {
  if (message === 'close') void close().then(() => process.exit(0));
});
try {
  await withAdmin((c) => c.query('CREATE DATABASE ' + name));
  dbCreated = true;
  await runMigrations(urlFor(name));
  fakes.listen(providerPort, '127.0.0.1');
  await once(fakes, 'listening');
  const now = new Date();
  await seedDemoData(deps.db, { today: todayInWaterloo(now), now });
  await backfillEmbeddings(deps.db, createOpenAIEmbedder(deps.config.openai!));
  server = createApp(deps, fileURLToPath(new URL('../../apps/web/dist/', import.meta.url))).listen(
    appPort,
    '127.0.0.1',
  );
  await once(server, 'listening');
  process.send?.('ready');
} catch (error) {
  await close();
  throw error;
}
