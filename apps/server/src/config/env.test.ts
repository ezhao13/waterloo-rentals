import { describe, expect, it } from 'vitest';

import { ConfigError, parseEnv } from './env.js';

const BASE = { DATABASE_URL: 'postgres://wr:wr@localhost:5432/waterloo_rentals' };

const PRODUCTION = {
  ...BASE,
  NODE_ENV: 'production',
  APP_URL: 'https://waterloo-rentals.is-a.dev',
  REDIS_URL: 'rediss://default:secret@example.upstash.io:6379',
  GOOGLE_CLIENT_ID: '1234-abc.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'GOCSPX-not-a-real-secret',
  STRIPE_SECRET_KEY: 'sk_test_fake_key_for_tests',
  STRIPE_WEBHOOK_SECRET: 'whsec_NotARealSecret',
};

function issuesFor(source: Record<string, string>): string[] {
  try {
    parseEnv(source);
    return [];
  } catch (error) {
    if (error instanceof ConfigError) return error.issues;
    throw error;
  }
}

describe('parseEnv', () => {
  it('applies development defaults with only a database URL', () => {
    const config = parseEnv(BASE);
    expect(config.env).toBe('development');
    expect(config.appOrigin).toBe('http://localhost:5173');
    expect(config.session.cookieName).toBe('wr_session');
    expect(config.redis.url).toBeNull();
    expect(config.openai).toBeNull();
    expect(config.rateLimits.aiPerMinute).toBe(10);
    expect(config.database.migrationUrl).toBe(BASE.DATABASE_URL);
  });

  it('treats blank values as unset', () => {
    const config = parseEnv({ ...BASE, GOOGLE_CLIENT_ID: '', OPENAI_API_KEY: '  ', REDIS_URL: '' });
    expect(config.google).toBeNull();
    expect(config.openai).toBeNull();
  });

  it('refuses live Stripe keys everywhere', () => {
    for (const key of ['sk_live_51abc', 'rk_live_51abc']) {
      expect(issuesFor({ ...BASE, STRIPE_SECRET_KEY: key })).toEqual([
        expect.stringContaining('TEST-mode key'),
      ]);
    }
  });

  it('never echoes secret values in error messages', () => {
    const issues = issuesFor({
      ...BASE,
      STRIPE_SECRET_KEY: 'sk_live_TOPSECRET',
      OPENAI_API_KEY: 'TOPSECRET',
      DATABASE_URL: 'mysql://root:TOPSECRET@db/x',
    });
    expect(issues.length).toBe(3);
    expect(issues.join('\n')).not.toContain('TOPSECRET');
  });

  it('requires shared Redis, Google and Stripe in production', () => {
    const issues = issuesFor({ ...BASE, NODE_ENV: 'production', APP_URL: 'https://x.dev' });
    for (const key of [
      'REDIS_URL',
      'GOOGLE_CLIENT_ID',
      'STRIPE_SECRET_KEY',
      'STRIPE_WEBHOOK_SECRET',
    ]) {
      expect(issues.some((i) => i.startsWith(`${key} is required in production`))).toBe(true);
    }
  });

  it('accepts a complete production configuration with secure cookies', () => {
    const config = parseEnv(PRODUCTION);
    expect(config.isProduction).toBe(true);
    expect(config.session).toEqual({
      cookieName: '__Host-wr_session',
      oauthCookieName: '__Host-wr_oauth',
      secureCookies: true,
    });
    expect(config.appOrigin).toBe('https://waterloo-rentals.is-a.dev');
  });

  it('rejects http origins and fake API hosts in production', () => {
    const issues = issuesFor({
      ...PRODUCTION,
      APP_URL: 'http://waterloo-rentals.is-a.dev',
      OPENAI_BASE_URL: 'http://localhost:4010',
      STRIPE_API_BASE: 'http://localhost:4020',
    });
    expect(issues).toHaveLength(3);
  });

  it('disables dev login in production and on Vercel even when the flag is set', () => {
    expect(parseEnv({ ...BASE, ENABLE_DEV_LOGIN: 'true' }).devLoginEnabled).toBe(true);
    expect(parseEnv({ ...PRODUCTION, ENABLE_DEV_LOGIN: 'true' }).devLoginEnabled).toBe(false);
    const preview = parseEnv({ ...BASE, ENABLE_DEV_LOGIN: 'true', VERCEL: '1' });
    expect(preview.devLoginEnabled).toBe(false);
    expect(preview.warnings).toContain('ENABLE_DEV_LOGIN is ignored in production and on Vercel.');
  });

  it('rejects an APP_URL with a path and half-configured Google OAuth', () => {
    const issues = issuesFor({
      ...BASE,
      APP_URL: 'http://localhost:5173/app',
      GOOGLE_CLIENT_ID: '1-a.apps.googleusercontent.com',
    });
    expect(issues).toHaveLength(2);
  });
});
