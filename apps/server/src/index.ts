/** Local development and Docker entry point. Vercel uses vercel.ts instead. */
import { createApp } from './app.js';
import { getConfig } from './config/env.js';
import { closeDeps, createDeps } from './deps.js';

const config = getConfig();
const deps = createDeps(config);
const { logger } = deps;
for (const warning of config.warnings) logger.warn(warning);

const server = createApp(deps, process.env.WEB_DIST).listen(config.port, () => {
  logger.info(`API listening on http://localhost:${config.port}`);
});

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'shutting down');
  server.close();
  await closeDeps(deps);
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => logger.error({ err: reason }, 'unhandled rejection'));
