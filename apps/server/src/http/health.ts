import { sql } from 'kysely';
import type { RequestHandler } from 'express';

import type { AppDeps } from '../deps.js';

type Check = 'ok' | 'down' | 'disabled';

async function withTimeout(promise: Promise<unknown>, ms: number): Promise<Check> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), ms);
      }),
    ]);
    return 'ok';
  } catch {
    return 'down';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GET /api/health: checks Postgres and Redis. Results are reused for 5 s so the
 * endpoint can't be used to hammer the database.
 */
export function health(deps: AppDeps): RequestHandler {
  let last: { at: number; body: { status: string; db: Check; redis: Check } } | undefined;

  return async (_req, res) => {
    if (!last || Date.now() - last.at > 5_000) {
      const [db, redis] = await Promise.all([
        withTimeout(sql`SELECT 1`.execute(deps.db), 2_000),
        deps.redis ? withTimeout(deps.redis.ping(), 1_000) : Promise.resolve<Check>('disabled'),
      ]);
      last = { at: Date.now(), body: { status: db === 'ok' ? 'ok' : 'degraded', db, redis } };
    }
    res
      .status(last.body.db === 'ok' ? 200 : 503)
      .set('Cache-Control', 'no-store')
      .json({ ...last.body, commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null });
  };
}
