import { CSRF_HEADER } from '@wr/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DEV_EMAIL_DOMAIN } from '../../src/modules/users/users.js';
import { cookieHeader, setCookies } from '../helpers/cookies.js';
import { insertUser } from '../helpers/factories.js';
import { createTestApp, gqlBody, type TestApp } from '../helpers/test-app.js';

const PATH = '/api/auth/dev-login';

let app: TestApp;
beforeAll(async () => {
  app = await createTestApp({ RATE_LIMIT_AUTH_PER_10_MIN: '1000' });
});
afterAll(async () => {
  await app.close();
});

function devLogin(body: unknown, target: TestApp = app) {
  return target.request
    .post(PATH)
    .set(CSRF_HEADER, '1')
    .send(body as object);
}

async function viewer(cookie: string) {
  const res = await app.graphql(`{ me { id name email role isDemo } }`, undefined, { cookie });
  return gqlBody<{
    me: { id: string; name: string; email: string; role: string | null; isDemo: boolean } | null;
  }>(res).data?.me;
}

describe('POST /api/auth/dev-login (enabled)', () => {
  it('signs in as a demo tenant', async () => {
    const res = await devLogin({ role: 'TENANT' }).expect(200);
    expect(res.body).toEqual({ redirectTo: '/' });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(setCookies(res).get('wr_session')).toMatchObject({ httpOnly: true, sameSite: 'lax' });
    expect(await viewer(cookieHeader(res, 'wr_session'))).toMatchObject({
      name: 'Local Tenant',
      email: `demo-tenant@${DEV_EMAIL_DOMAIN}`,
      role: 'TENANT',
      isDemo: true,
    });
  });

  it('reuses the account for a handle and gives it exactly the requested role', async () => {
    const first = await devLogin({ role: 'LANDLORD', handle: 'e2e-landlord-1' }).expect(200);
    const second = await devLogin({ role: 'TENANT', handle: 'e2e-landlord-1' }).expect(200);
    const a = await viewer(cookieHeader(first, 'wr_session'));
    const b = await viewer(cookieHeader(second, 'wr_session'));
    expect(b?.id).toBe(a?.id);
    expect(b?.role).toBe('TENANT');
  });

  it('sends a role-less account to role choice, keeping a same-site returnTo', async () => {
    const res = await devLogin({ role: null, returnTo: '/listings/abc' }).expect(200);
    expect(res.body).toEqual({ redirectTo: '/welcome?returnTo=%2Flistings%2Fabc' });
    expect((await viewer(cookieHeader(res, 'wr_session')))?.role).toBeNull();
  });

  it.each(['//evil.example', '/.//evil.example/phish', '/%2e%2e//evil.example'])(
    'ignores the off-site returnTo %j',
    async (returnTo) => {
      const res = await devLogin({ role: 'TENANT', returnTo }).expect(200);
      expect(res.body).toEqual({ redirectTo: '/' });
    },
  );

  it('requires the CSRF header', async () => {
    const res = await app.request.post(PATH).send({ role: 'TENANT' }).expect(403);
    expect(setCookies(res).has('wr_session')).toBe(false);
  });

  it.each([
    ['an unknown role', { role: 'ADMIN' }],
    ['no role at all', {}],
    ['a handle with capitals', { role: 'TENANT', handle: 'Demo' }],
    ['a handle that is too long', { role: 'TENANT', handle: 'a'.repeat(33) }],
    ['an unexpected field', { role: 'TENANT', email: 'someone@gmail.com' }],
  ])('rejects %s', async (_label, body) => {
    const res = await devLogin(body).expect(400);
    expect(setCookies(res).has('wr_session')).toBe(false);
  });

  it('rejects a body that is not JSON', async () => {
    await app.request
      .post(PATH)
      .set(CSRF_HEADER, '1')
      .set('Content-Type', 'text/plain')
      .send('role=TENANT')
      .expect(400);
  });

  it('cannot take over an account that signs in with Google', async () => {
    // Not reachable by handle (Google emails are never on the .test domain), but if a
    // row ever matched, the upsert would leave it alone.
    await insertUser(app.deps.db, {
      email: `taken@${DEV_EMAIL_DOMAIN}`,
      google_sub: 'google-real',
      is_demo: false,
    });
    await devLogin({ role: 'LANDLORD', handle: 'taken' }).expect(409);
  });

  it('is advertised to the web app', async () => {
    const body = gqlBody(await app.graphql(`{ signInOptions { google devLogin } }`));
    expect(body.data).toEqual({ signInOptions: { google: false, devLogin: true } });
  });

  it('is rate limited like the other sign-in routes', async () => {
    const limited = await createTestApp({ RATE_LIMIT_AUTH_PER_10_MIN: '1' });
    try {
      await devLogin({ role: 'TENANT' }, limited).expect(200);
      const res = await devLogin({ role: 'TENANT' }, limited).expect(429);
      expect(res.body).toMatchObject({ error: 'rate_limited' });
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    } finally {
      await limited.close();
    }
  });
});

describe('POST /api/auth/dev-login (disabled)', () => {
  const PRODUCTION = {
    NODE_ENV: 'production',
    APP_URL: 'https://waterloo-rentals.example',
    GOOGLE_CLIENT_ID: 'wr-test-client.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'wr-test-client-secret',
    STRIPE_SECRET_KEY: 'sk_test_unit',
    STRIPE_WEBHOOK_SECRET: 'whsec_unit',
    ENABLE_DEV_LOGIN: 'true',
  };

  it.each([
    ['ENABLE_DEV_LOGIN is false', { ENABLE_DEV_LOGIN: 'false' }],
    ['NODE_ENV is production, even with ENABLE_DEV_LOGIN=true', PRODUCTION],
    [
      'running on Vercel, even with ENABLE_DEV_LOGIN=true',
      { VERCEL: '1', ENABLE_DEV_LOGIN: 'true' },
    ],
  ])('does not exist when %s', async (_label, env) => {
    const target = await createTestApp(env);
    try {
      const res = await devLogin({ role: 'TENANT' }, target).expect(404);
      expect(res.body).toEqual({ error: 'not_found' });
      expect(setCookies(res).size).toBe(0);
      const options = gqlBody(await target.graphql(`{ signInOptions { devLogin } }`));
      expect(options.data).toEqual({ signInOptions: { devLogin: false } });
    } finally {
      await target.close();
    }
  });
});
