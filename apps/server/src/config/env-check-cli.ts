/**
 * `npm run env:check [-- --production]`
 *
 * Validates the environment the same way the server does and prints which
 * variables are set, without ever printing a value. With --production the rules
 * for a deployed instance are applied (useful after `vercel env pull`).
 */
import { ConfigError, ENV_KEYS, SECRET_ENV_KEYS, parseEnv } from './env.js';

const production = process.argv.includes('--production');
const source = production ? { ...process.env, NODE_ENV: 'production' } : process.env;

console.log(`Checking environment${production ? ' (production rules)' : ''}\n`);
for (const key of ENV_KEYS) {
  const raw = source[key]?.trim();
  const state = raw ? (SECRET_ENV_KEYS.has(key) ? 'set (secret)' : 'set') : 'not set';
  console.log(`  ${key.padEnd(32)} ${state}`);
}

try {
  const config = parseEnv(source);
  console.log('\nOK. Features:');
  console.log(`  Google sign-in   ${config.google ? 'on' : 'off'}`);
  console.log(`  Dev sign-in      ${config.devLoginEnabled ? 'on' : 'off'}`);
  console.log(
    `  AI search        ${config.openai ? `on (${config.openai.model})` : 'off: keyword mode'}`,
  );
  console.log(`  Stripe checkout  ${config.stripe ? 'on (test mode)' : 'off'}`);
  console.log(`  Stripe webhooks  ${config.stripe?.webhookSecret ? 'on' : 'off'}`);
  console.log(`  Redis            ${config.redis.url ? 'on' : 'off: in-memory fallback'}`);
  for (const warning of config.warnings) console.log(`\nNote: ${warning}`);
} catch (error) {
  if (!(error instanceof ConfigError)) throw error;
  console.error('\nProblems:');
  for (const issue of error.issues) console.error(`  - ${issue}`);
  process.exitCode = 1;
}
