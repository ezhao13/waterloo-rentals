/**
 * Vercel function entry. scripts/build-vercel.mjs bundles this file into
 * .vercel/output/functions/api.func with Vercel's Node helpers turned off, so
 * Express receives the untouched request stream (Stripe signatures are computed
 * over the raw body).
 */
import { attachDatabasePool } from '@vercel/functions';

import { createApp } from './app.js';
import { getConfig } from './config/env.js';
import { createDeps } from './deps.js';

const deps = createDeps(getConfig());
// Lets Vercel close idle Postgres clients before the instance is suspended.
attachDatabasePool(deps.pool);
for (const warning of deps.config.warnings) deps.logger.warn(warning);

export default createApp(deps);
