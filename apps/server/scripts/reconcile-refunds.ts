import { getConfig } from '../src/config/env.js';
import { createDeps, closeDeps } from '../src/deps.js';
import { reconcilePendingRefunds } from '../src/modules/bookings/webhook.js';
const deps = createDeps(getConfig());
try {
  await reconcilePendingRefunds(deps);
  console.log('Pending refunds reconciled.');
} finally {
  await closeDeps(deps);
}
