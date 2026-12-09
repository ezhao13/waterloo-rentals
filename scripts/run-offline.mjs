import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Invoke the tsx CLI with Node directly so arguments survive on Windows as well as Linux.
const [, , command, ...args] = process.argv;
if (command !== 'tsx') throw new Error('Expected the tsx command');
const origin = 'http://127.0.0.1:' + (process.env.LOCAL_PROVIDER_PORT ?? '4401');
const proc = spawn(process.execPath, [fileURLToPath(import.meta.resolve('tsx/cli')), ...args], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'development',
    ENABLE_DEV_LOGIN: 'true',
    DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://wr:wr@localhost:5432/waterloo_rentals',
    REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379',
    OPENAI_BASE_URL: origin + '/v1',
    OPENAI_API_KEY: 'sk-local-development-only',
    STRIPE_API_BASE: origin,
    STRIPE_SECRET_KEY: 'sk_test_localdevelopmentonly',
    STRIPE_WEBHOOK_SECRET: 'whsec_localdevelopmentonly',
  },
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => proc.kill(signal));
proc.on('exit', (code) => (process.exitCode = code ?? 1));
