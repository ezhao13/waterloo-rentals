import { z } from 'zod';

/**
 * Environment configuration. Everything the server reads from process.env goes
 * through this schema once, at startup. Error messages name the variable and the
 * rule it broke but never echo the value, so they are safe to log.
 */

const flag = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');
const positiveInt = (fallback: number) =>
  z.coerce.number().int().positive().max(1_000_000).default(fallback);
const postgresUrl = z.url({
  protocol: /^postgres(?:ql)?$/,
  error: (issue) =>
    issue.input === undefined ? 'is required' : 'must be a postgres:// connection string',
});
const httpUrl = z.url({ protocol: /^https?$/, error: 'must be an http(s) URL' });
const modelName = z.string().regex(/^[\w.:-]{1,64}$/, 'is not a valid model name');

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_URL: httpUrl.default('http://localhost:5173'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  ENABLE_DEV_LOGIN: flag.default(false),
  VERCEL: z.string().optional(),

  DATABASE_URL: postgresUrl,
  DATABASE_URL_UNPOOLED: postgresUrl.optional(),

  REDIS_URL: z
    .url({ protocol: /^rediss?$/, error: 'must be a redis:// or rediss:// URL' })
    .optional(),
  REDIS_KEY_PREFIX: z
    .string()
    .regex(/^[A-Za-z0-9:_-]{1,32}$/, 'may only contain letters, digits, ":", "_" and "-"')
    .default('wr:'),

  GOOGLE_CLIENT_ID: z
    .string()
    .regex(/^[\w-]+\.apps\.googleusercontent\.com$/, 'must end in .apps.googleusercontent.com')
    .optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(8, 'looks too short').optional(),

  OPENAI_API_KEY: z
    .string()
    .regex(/^sk-[\w-]{16,}$/, 'must start with sk-')
    .optional(),
  OPENAI_MODEL: modelName.default('gpt-6-luna'),
  OPENAI_REASONING_EFFORT: z.enum(['none', 'low', 'medium', 'high']).default('none'),
  OPENAI_EMBEDDING_MODEL: modelName.default('text-embedding-3-small'),
  OPENAI_BASE_URL: httpUrl.optional(),
  AI_DAILY_BUDGET: z.coerce.number().int().min(0).max(1_000_000).default(1500),

  STRIPE_SECRET_KEY: z
    .string()
    .regex(
      /^(?:sk|rk)_test_\w+$/,
      'must be a Stripe TEST-mode key (sk_test_… or rk_test_…); live keys are refused',
    )
    .optional(),
  STRIPE_WEBHOOK_SECRET: z
    .string()
    .regex(/^whsec_[A-Za-z0-9+/=]+$/, 'must start with whsec_')
    .optional(),
  STRIPE_API_BASE: httpUrl.optional(),

  RATE_LIMIT_AI_PER_MINUTE: positiveInt(10),
  RATE_LIMIT_AI_PER_DAY: positiveInt(100),
  RATE_LIMIT_AUTH_PER_10_MIN: positiveInt(20),
  RATE_LIMIT_GRAPHQL_PER_MINUTE: positiveInt(300),
  RATE_LIMIT_CHECKOUT_PER_10_MIN: positiveInt(10),
});

type Env = z.output<typeof EnvSchema>;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function checkCrossFieldRules(env: Env, ctx: z.RefinementCtx<Env>): void {
  const issue = (key: keyof Env, message: string) =>
    ctx.addIssue({ code: 'custom', path: [key], message });

  const appUrl = new URL(env.APP_URL);
  if (appUrl.pathname !== '/' || appUrl.search || appUrl.hash || appUrl.username) {
    issue(
      'APP_URL',
      'must be an origin such as https://example.com (no path, query or credentials)',
    );
  }
  if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
    issue('GOOGLE_CLIENT_SECRET', 'set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither');
  }
  if (env.STRIPE_WEBHOOK_SECRET && !env.STRIPE_SECRET_KEY) {
    issue('STRIPE_SECRET_KEY', 'is required when STRIPE_WEBHOOK_SECRET is set');
  }

  if (env.NODE_ENV !== 'production') return;

  const required: Array<[keyof Env, string]> = [
    ['REDIS_URL', 'rate limits must be shared by every serverless instance'],
    ['GOOGLE_CLIENT_ID', 'needed for sign-in'],
    ['GOOGLE_CLIENT_SECRET', 'needed for sign-in'],
    ['STRIPE_SECRET_KEY', 'needed for checkout'],
    ['STRIPE_WEBHOOK_SECRET', 'needed to confirm payments'],
  ];
  for (const [key, why] of required) {
    if (env[key] === undefined) issue(key, `is required in production (${why})`);
  }
  for (const key of ['OPENAI_BASE_URL', 'STRIPE_API_BASE'] as const) {
    if (env[key])
      issue(key, 'must not be set in production; it sends API calls to a non-official host');
  }
  if (appUrl.protocol !== 'https:' && !LOCAL_HOSTS.has(appUrl.hostname)) {
    issue('APP_URL', 'must use https in production');
  }
}

export type NodeEnv = Env['NODE_ENV'];
export type LogLevel = Env['LOG_LEVEL'];
export type ReasoningEffort = Env['OPENAI_REASONING_EFFORT'];

export interface Config {
  env: NodeEnv;
  isProduction: boolean;
  onVercel: boolean;
  /** Public origin, e.g. "https://waterloo-rentals.is-a.dev" (no trailing slash). */
  appOrigin: string;
  port: number;
  logLevel: LogLevel;
  /** Passwordless demo sign-in. Never true in production or on Vercel. */
  devLoginEnabled: boolean;
  session: { cookieName: string; oauthCookieName: string; secureCookies: boolean };
  database: { url: string; migrationUrl: string };
  redis: { url: string | null; keyPrefix: string };
  google: { clientId: string; clientSecret: string } | null;
  openai: {
    apiKey: string;
    model: string;
    reasoningEffort: ReasoningEffort;
    embeddingModel: string;
    baseUrl: string | null;
  } | null;
  stripe: { secretKey: string; webhookSecret: string | null; apiBase: string | null } | null;
  ai: { dailyBudget: number };
  rateLimits: {
    aiPerMinute: number;
    aiPerDay: number;
    authPer10Min: number;
    graphqlPerMinute: number;
    checkoutPer10Min: number;
  };
  /** Human-readable notes about ignored settings, logged once at startup. */
  warnings: string[];
}

export class ConfigError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid environment configuration:\n  - ${issues.join('\n  - ')}`);
    this.name = 'ConfigError';
  }
}

/** Blank values (`KEY=` in .env) mean "unset". */
function withoutBlanks(source: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    const trimmed = value?.trim();
    if (trimmed) out[key] = trimmed;
  }
  return out;
}

export function parseEnv(source: NodeJS.ProcessEnv): Config {
  const result = EnvSchema.superRefine(checkCrossFieldRules).safeParse(withoutBlanks(source));
  if (!result.success) {
    throw new ConfigError(
      result.error.issues.map((i) => `${i.path.join('.') || '(root)'} ${i.message}`),
    );
  }
  const env = result.data;
  const isProduction = env.NODE_ENV === 'production';
  const onVercel = env.VERCEL !== undefined;
  const appUrl = new URL(env.APP_URL);
  const secureCookies = appUrl.protocol === 'https:';
  const warnings: string[] = [];

  if (env.ENABLE_DEV_LOGIN && (isProduction || onVercel)) {
    warnings.push('ENABLE_DEV_LOGIN is ignored in production and on Vercel.');
  }
  if (!env.OPENAI_API_KEY) {
    warnings.push('OPENAI_API_KEY is not set: search runs in keyword mode only.');
  }

  return {
    env: env.NODE_ENV,
    isProduction,
    onVercel,
    appOrigin: appUrl.origin,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    devLoginEnabled: env.ENABLE_DEV_LOGIN && !isProduction && !onVercel,
    session: {
      // The __Host- prefix makes the browser refuse the cookie unless it is Secure,
      // host-only and Path=/, which rules out subdomain cookie injection.
      cookieName: secureCookies ? '__Host-wr_session' : 'wr_session',
      // Holds the OAuth state and PKCE verifier for the few minutes a sign-in takes.
      oauthCookieName: secureCookies ? '__Host-wr_oauth' : 'wr_oauth',
      secureCookies,
    },
    database: {
      url: env.DATABASE_URL,
      migrationUrl: env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL,
    },
    redis: { url: env.REDIS_URL ?? null, keyPrefix: env.REDIS_KEY_PREFIX },
    google:
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
        : null,
    openai: env.OPENAI_API_KEY
      ? {
          apiKey: env.OPENAI_API_KEY,
          model: env.OPENAI_MODEL,
          reasoningEffort: env.OPENAI_REASONING_EFFORT,
          embeddingModel: env.OPENAI_EMBEDDING_MODEL,
          baseUrl: env.OPENAI_BASE_URL ?? null,
        }
      : null,
    stripe: env.STRIPE_SECRET_KEY
      ? {
          secretKey: env.STRIPE_SECRET_KEY,
          webhookSecret: env.STRIPE_WEBHOOK_SECRET ?? null,
          apiBase: env.STRIPE_API_BASE ?? null,
        }
      : null,
    ai: { dailyBudget: env.AI_DAILY_BUDGET },
    rateLimits: {
      aiPerMinute: env.RATE_LIMIT_AI_PER_MINUTE,
      aiPerDay: env.RATE_LIMIT_AI_PER_DAY,
      authPer10Min: env.RATE_LIMIT_AUTH_PER_10_MIN,
      graphqlPerMinute: env.RATE_LIMIT_GRAPHQL_PER_MINUTE,
      checkoutPer10Min: env.RATE_LIMIT_CHECKOUT_PER_10_MIN,
    },
    warnings,
  };
}

/** Names of the variables the schema knows about (for env:check). */
export const ENV_KEYS = Object.keys(EnvSchema.shape) as Array<keyof Env>;

/** Variables whose values must never be printed. */
export const SECRET_ENV_KEYS = new Set<string>([
  'DATABASE_URL',
  'DATABASE_URL_UNPOOLED',
  'REDIS_URL',
  'GOOGLE_CLIENT_SECRET',
  'OPENAI_API_KEY',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
]);

let cached: Config | undefined;

/** Parses process.env once per process. */
export function getConfig(): Config {
  cached ??= parseEnv(process.env);
  return cached;
}
