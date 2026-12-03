import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { OAUTH_TRANSACTION_TTL_MS } from '../../src/auth/cookies.js';
import { pkceChallenge, TOKEN_PATTERN } from '../../src/auth/tokens.js';
import { cookieHeader, setCookies } from '../helpers/cookies.js';
import { insertUser } from '../helpers/factories.js';
import {
  createFakeGoogle,
  strangerKey,
  TEST_CLIENT_ID,
  TEST_CLIENT_SECRET,
  type IdTokenOptions,
} from '../helpers/fake-google.js';
import { createTestApp, gqlBody, type TestApp } from '../helpers/test-app.js';

const google = createFakeGoogle();
const network = setupServer(...google.handlers);

const GOOGLE_ENV = { GOOGLE_CLIENT_ID: TEST_CLIENT_ID, GOOGLE_CLIENT_SECRET: TEST_CLIENT_SECRET };
const REDIRECT_URI = 'http://localhost:4000/api/auth/google/callback';

let clock = new Date();
let app: TestApp;

beforeAll(async () => {
  network.listen({
    // supertest talks to the app over loopback; anything else must be a mocked Google call.
    onUnhandledFrame({ frame, defaults }) {
      const { request } = frame.data as { request?: Request };
      const host = request ? new URL(request.url).hostname : '';
      if (host === '127.0.0.1' || host === 'localhost' || host === '::1') return;
      defaults.error();
    },
  });
  // Every request here comes from one loopback address; the limit has its own test below.
  app = await createTestApp(
    { ...GOOGLE_ENV, RATE_LIMIT_AUTH_PER_10_MIN: '1000' },
    { now: () => clock },
  );
});
afterAll(async () => {
  await app.close();
  network.close();
});
beforeEach(() => {
  clock = new Date();
  google.tokenRequests.length = 0;
});
afterEach(() => {
  google.codes.clear();
});

let codeCounter = 0;
/**
 * Registers what Google will answer for a fresh authorization code. Each code is
 * a different Google account (sub and email) unless the claims say otherwise.
 */
function code(options: IdTokenOptions | 'invalid_grant' = {}): string {
  const n = ++codeCounter;
  const value = `4/0AVG7fiT-test-${n}`;
  google.codes.set(
    value,
    options === 'invalid_grant'
      ? options
      : {
          ...options,
          claims: { sub: `google-${n}`, email: `person.${n}@gmail.com`, ...options.claims },
        },
  );
  return value;
}

async function begin(target: TestApp = app, returnTo?: string) {
  const query = returnTo === undefined ? '' : `?returnTo=${encodeURIComponent(returnTo)}`;
  const res = await target.request.get(`/api/auth/google/start${query}`).expect(302);
  const location = new URL(String(res.headers.location));
  return {
    res,
    location,
    state: location.searchParams.get('state') ?? '',
    cookie: cookieHeader(res, 'wr_oauth'),
  };
}

function callback(params: Record<string, string>, cookie?: string, target: TestApp = app) {
  const req = target.request.get(
    `/api/auth/google/callback?${new URLSearchParams(params).toString()}`,
  );
  if (cookie) req.set('Cookie', cookie);
  return req.expect(302);
}

async function viewer(cookie: string) {
  const res = await app.graphql(`{ me { id name email role } }`, undefined, { cookie });
  return gqlBody<{ me: { id: string; name: string; email: string; role: string | null } | null }>(
    res,
  ).data?.me;
}

describe('GET /api/auth/google/start', () => {
  it('sends the browser to Google with state, a PKCE S256 challenge and the basic scopes', async () => {
    const { res, location, state } = await begin(app, '/listings/abc');
    expect(`${location.origin}${location.pathname}`).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth',
    );
    const params = Object.fromEntries(location.searchParams);
    expect(params).toMatchObject({
      client_id: TEST_CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: 'code',
      code_challenge_method: 'S256',
      access_type: 'online',
      prompt: 'select_account',
    });
    expect(params.scope?.split(' ').sort()).toEqual(['email', 'openid', 'profile']);
    expect(state).toMatch(TOKEN_PATTERN);
    expect(params.code_challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(setCookies(res).get('wr_oauth')).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: OAUTH_TRANSACTION_TTL_MS / 1000,
    });
  });

  it('uses a new state and challenge every time', async () => {
    const first = await begin();
    const second = await begin();
    expect(second.state).not.toBe(first.state);
    expect(second.location.searchParams.get('code_challenge')).not.toBe(
      first.location.searchParams.get('code_challenge'),
    );
  });
});

describe('GET /api/auth/google/callback', () => {
  it('creates the user, starts a session and sends a new user to role choice', async () => {
    const { location, state, cookie } = await begin(app, '/listings/abc');
    const res = await callback(
      {
        code: code({
          claims: { sub: 'google-new-1', email: 'new.person@gmail.com', name: 'New Person' },
        }),
        state,
        scope: 'openid email profile',
        authuser: '0',
      },
      cookie,
    );
    expect(res.headers.location).toBe('/welcome?returnTo=%2Flistings%2Fabc');
    const cookies = setCookies(res);
    expect(cookies.get('wr_oauth')).toMatchObject({ value: '', maxAge: 0 });
    expect(cookies.get('wr_session')).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/' });
    expect(cookies.get('wr_session')?.value).toMatch(TOKEN_PATTERN);

    const me = await viewer(cookieHeader(res, 'wr_session'));
    expect(me).toMatchObject({ name: 'New Person', email: 'new.person@gmail.com', role: null });
    const row = await app.deps.db
      .selectFrom('users')
      .selectAll()
      .where('google_sub', '=', 'google-new-1')
      .executeTakeFirstOrThrow();
    expect(row).toMatchObject({
      is_demo: false,
      avatar_url: 'https://lh3.googleusercontent.com/a/test-picture',
    });

    // The code was redeemed server-side with the secret and the matching PKCE verifier.
    const [request] = google.tokenRequests;
    expect(request?.get('grant_type')).toBe('authorization_code');
    expect(request?.get('redirect_uri')).toBe(REDIRECT_URI);
    expect(request?.get('client_id')).toBe(TEST_CLIENT_ID);
    expect(request?.get('client_secret')).toBe(TEST_CLIENT_SECRET);
    expect(pkceChallenge(request?.get('code_verifier') ?? '')).toBe(
      location.searchParams.get('code_challenge'),
    );
  });

  it('sends a returning user with a role straight back, refreshing their profile', async () => {
    const user = await insertUser(app.deps.db, { google_sub: 'google-returning', role: 'TENANT' });
    const { state, cookie } = await begin(app, '/about');
    const res = await callback(
      {
        code: code({
          claims: { sub: 'google-returning', email: 'renamed@gmail.com', name: 'Renamed' },
        }),
        state,
      },
      cookie,
    );
    expect(res.headers.location).toBe('/about');
    expect(await viewer(cookieHeader(res, 'wr_session'))).toEqual({
      id: user.id,
      name: 'Renamed',
      email: 'renamed@gmail.com',
      role: 'TENANT',
    });
  });

  it('replaces a session the browser already had (no session fixation)', async () => {
    const someone = await insertUser(app.deps.db);
    const oldSession = await app.sessionCookie(someone.id);
    const { state, cookie } = await begin();
    const res = await callback(
      { code: code({ claims: { sub: 'google-fixation' } }), state },
      `${cookie}; ${oldSession}`,
    );
    expect(setCookies(res).get('wr_session')?.value).not.toBe(oldSession.split('=')[1]);
    expect(await viewer(oldSession)).toBeNull();
  });

  it('never redirects off-site, whatever returnTo says', async () => {
    const { state, cookie } = await begin(app, 'https://evil.example/phish');
    const res = await callback(
      { code: code({ claims: { sub: 'google-open-redirect' } }), state },
      cookie,
    );
    expect(res.headers.location).toBe('/welcome');
  });

  describe('turns failures into an explanation on the sign-in page', () => {
    interface Failure {
      when: string;
      params: () => Record<string, string>;
      /** Send the browser's transaction cookie along (the normal case). */
      withCookie?: boolean;
      expected: string;
    }
    const past = () => Math.floor(Date.now() / 1000) - 7_200;
    it.each<Failure>([
      {
        when: 'the state does not match the one this browser was given',
        params: () => ({ code: code(), state: 'A'.repeat(43) }),
        expected: 'expired',
      },
      {
        when: 'there is no transaction cookie',
        params: () => ({ code: code() }),
        withCookie: false,
        expected: 'expired',
      },
      {
        when: 'the user cancelled at Google',
        params: () => ({ error: 'access_denied' }),
        expected: 'cancelled',
      },
      {
        when: 'Google reported another error',
        params: () => ({ error: 'server_error' }),
        expected: 'failed',
      },
      {
        when: 'Google rejects the code',
        params: () => ({ code: code('invalid_grant') }),
        expected: 'failed',
      },
      {
        when: 'the ID token is for another client',
        params: () => ({
          code: code({ claims: { aud: 'someone-else.apps.googleusercontent.com' } }),
        }),
        expected: 'failed',
      },
      {
        when: 'the ID token has a foreign issuer',
        params: () => ({ code: code({ claims: { iss: 'https://evil.example' } }) }),
        expected: 'failed',
      },
      {
        when: 'the ID token has expired',
        params: () => ({ code: code({ claims: { iat: past(), exp: past() + 3_600 } }) }),
        expected: 'failed',
      },
      {
        when: 'the ID token was not signed by Google',
        params: () => ({ code: code({ signWith: strangerKey() }) }),
        expected: 'failed',
      },
      {
        when: 'the ID token has no email',
        params: () => ({ code: code({ claims: { email: undefined } }) }),
        expected: 'failed',
      },
      {
        when: 'the Google email is not verified',
        params: () => ({ code: code({ claims: { email_verified: false } }) }),
        expected: 'unverified',
      },
    ])('when $when', async ({ params, withCookie = true, expected }) => {
      const { state, cookie } = await begin(app, '/about');
      const res = await callback({ state, ...params() }, withCookie ? cookie : undefined);
      // Without the cookie there is no stored returnTo to carry back.
      const returnTo = withCookie ? '&returnTo=%2Fabout' : '';
      expect(res.headers.location).toBe(`/sign-in?error=${expected}${returnTo}`);
      expect(setCookies(res).get('wr_session')).toBeUndefined();
      expect(setCookies(res).get('wr_oauth')?.maxAge).toBe(0);
    });

    it('when the code or state is missing or repeated', async () => {
      const { state, cookie } = await begin();
      for (const query of [`state=${state}`, `code=x`, `code=a&code=b&state=${state}`]) {
        const res = await app.request
          .get(`/api/auth/google/callback?${query}`)
          .set('Cookie', cookie)
          .expect(302);
        expect(res.headers.location).toBe('/sign-in?error=failed');
      }
    });

    it('when the sign-in took longer than ten minutes', async () => {
      const { state, cookie } = await begin();
      clock = new Date(clock.getTime() + OAUTH_TRANSACTION_TTL_MS + 1_000);
      const res = await callback({ code: code(), state }, cookie);
      expect(res.headers.location).toBe('/sign-in?error=expired');
      expect(google.tokenRequests).toHaveLength(0);
    });

    it('when the callback is replayed after it succeeded', async () => {
      const { state, cookie } = await begin();
      const params = { code: code({ claims: { sub: 'google-replay' } }), state };
      await callback(params, cookie);
      const replay = await callback(params, cookie);
      expect(replay.headers.location).toBe('/sign-in?error=failed');
      expect(setCookies(replay).get('wr_session')).toBeUndefined();
    });

    it('when another account already has the email address', async () => {
      await insertUser(app.deps.db, { google_sub: 'google-owner', email: 'taken@gmail.com' });
      const { state, cookie } = await begin();
      const res = await callback(
        { code: code({ claims: { sub: 'google-other', email: 'taken@gmail.com' } }), state },
        cookie,
      );
      expect(res.headers.location).toBe('/sign-in?error=failed');
      expect(setCookies(res).get('wr_session')).toBeUndefined();
    });

    it('never exchanges the code when the state check fails', async () => {
      const { cookie } = await begin();
      await callback({ code: code(), state: 'B'.repeat(43) }, cookie);
      expect(google.tokenRequests).toHaveLength(0);
    });
  });
});

describe('without Google credentials', () => {
  let bare: TestApp;
  beforeAll(async () => {
    bare = await createTestApp();
  });
  afterAll(async () => {
    await bare.close();
  });

  it('explains that Google sign-in is not set up', async () => {
    const start = await bare.request.get('/api/auth/google/start?returnTo=%2Fabout').expect(302);
    expect(start.headers.location).toBe('/sign-in?error=unavailable&returnTo=%2Fabout');
    const back = await bare.request.get('/api/auth/google/callback?code=x&state=y').expect(302);
    expect(back.headers.location).toBe('/sign-in?error=unavailable');
    const options = gqlBody(await bare.graphql(`{ signInOptions { google devLogin } }`));
    expect(options.data).toEqual({ signInOptions: { google: false, devLogin: true } });
  });
});

describe('auth rate limit', () => {
  let limited: TestApp;
  beforeAll(async () => {
    limited = await createTestApp({ ...GOOGLE_ENV, RATE_LIMIT_AUTH_PER_10_MIN: '2' });
  });
  afterAll(async () => {
    await limited.close();
  });

  it('sends a navigation back to the sign-in page once the window is full', async () => {
    await begin(limited);
    await begin(limited);
    const res = await limited.request.get('/api/auth/google/start?returnTo=%2Fabout').expect(302);
    expect(res.headers.location).toBe('/sign-in?error=rate_limited&returnTo=%2Fabout');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(setCookies(res).has('wr_oauth')).toBe(false);
  });
});
