import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createSession, SESSION_POLICY } from '../../src/auth/sessions.js';
import { hashToken, randomToken } from '../../src/auth/tokens.js';
import { setCookies } from '../helpers/cookies.js';
import { insertUser } from '../helpers/factories.js';
import { createTestApp, gqlBody, type TestApp } from '../helpers/test-app.js';

const ME = `{ me { id email role } }`;
const COOKIE = 'wr_session';

// A clock the tests move; the app reads it for every session decision.
let clock = new Date('2027-01-10T12:00:00Z');
const advance = (ms: number) => {
  clock = new Date(clock.getTime() + ms);
};

let app: TestApp;
beforeAll(async () => {
  app = await createTestApp({}, { now: () => clock });
});
afterAll(async () => {
  await app.close();
});
beforeEach(() => {
  clock = new Date('2027-01-10T12:00:00Z');
});

async function me(cookie: string) {
  const res = await app.graphql(ME, undefined, { cookie }).expect(200);
  return {
    res,
    me: gqlBody<{ me: { id: string; email: string; role: string } | null }>(res).data?.me,
  };
}

describe('session lookup', () => {
  it('resolves a live session cookie to the signed-in user', async () => {
    const user = await insertUser(app.deps.db, { role: 'LANDLORD' });
    const result = await me(await app.sessionCookie(user.id));
    expect(result.me).toEqual({ id: user.id, email: user.email, role: 'LANDLORD' });
    // Fresh session: nothing to slide, so no cookie is re-sent.
    expect(setCookies(result.res).has(COOKIE)).toBe(false);
  });

  it.each([
    ['garbage', 'not-a-token'],
    ['an unknown token', randomToken()],
    ['a session id instead of the token', hashToken(randomToken())],
    ['an empty value', ''],
  ])('treats %s as signed out and clears the cookie', async (_label, value) => {
    const result = await me(`${COOKIE}=${value}`);
    expect(result.me).toBeNull();
    expect(setCookies(result.res).get(COOKIE)).toMatchObject({ value: '', maxAge: 0 });
  });

  it('stores only the hash of the token', async () => {
    const user = await insertUser(app.deps.db);
    const { token } = await createSession(app.deps.db, user.id, clock);
    const rows = await app.deps.db
      .selectFrom('sessions')
      .select('id')
      .where('user_id', '=', user.id)
      .execute();
    expect(rows).toEqual([{ id: hashToken(token) }]);
  });

  it('expires a session that is not used for the whole TTL', async () => {
    const user = await insertUser(app.deps.db);
    const cookie = await app.sessionCookie(user.id);
    advance(SESSION_POLICY.ttlMs + 1);
    const result = await me(cookie);
    expect(result.me).toBeNull();
    expect(setCookies(result.res).get(COOKIE)?.maxAge).toBe(0);
  });
});

describe('sliding expiry', () => {
  it('slides the expiry (and the cookie) at most once per touch interval', async () => {
    const user = await insertUser(app.deps.db);
    const cookie = await app.sessionCookie(user.id);

    advance(SESSION_POLICY.touchIntervalMs / 2);
    expect(setCookies((await me(cookie)).res).has(COOKIE)).toBe(false);

    advance(SESSION_POLICY.touchIntervalMs);
    const touched = await me(cookie);
    expect(touched.me?.id).toBe(user.id);
    expect(setCookies(touched.res).get(COOKIE)).toMatchObject({
      value: cookie.split('=')[1],
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_POLICY.ttlMs / 1000,
    });
    const row = await app.deps.db
      .selectFrom('sessions')
      .select(['expires_at', 'last_seen_at'])
      .where('user_id', '=', user.id)
      .executeTakeFirstOrThrow();
    expect(row.last_seen_at.toISOString()).toBe(clock.toISOString());
    expect(row.expires_at.getTime()).toBe(clock.getTime() + SESSION_POLICY.ttlMs);
  });

  it('keeps a session that is used regularly alive past the original expiry', async () => {
    const user = await insertUser(app.deps.db);
    const cookie = await app.sessionCookie(user.id);
    advance(SESSION_POLICY.ttlMs - 60_000);
    expect((await me(cookie)).me?.id).toBe(user.id);
    advance(SESSION_POLICY.ttlMs - 60_000);
    expect((await me(cookie)).me?.id).toBe(user.id);
  });
});

describe('session housekeeping', () => {
  it(`keeps only the ${SESSION_POLICY.maxPerUser} most recently used sessions per user`, async () => {
    const user = await insertUser(app.deps.db);
    const tokens: string[] = [];
    for (let i = 0; i < SESSION_POLICY.maxPerUser + 3; i++) {
      advance(1_000);
      tokens.push((await createSession(app.deps.db, user.id, clock)).token);
    }
    const ids = (
      await app.deps.db.selectFrom('sessions').select('id').where('user_id', '=', user.id).execute()
    ).map((row) => row.id);
    expect(ids).toHaveLength(SESSION_POLICY.maxPerUser);
    expect(new Set(ids)).toEqual(new Set(tokens.slice(-SESSION_POLICY.maxPerUser).map(hashToken)));
  });

  it("drops a user's expired sessions when they sign in again", async () => {
    const user = await insertUser(app.deps.db);
    await createSession(app.deps.db, user.id, clock);
    advance(SESSION_POLICY.ttlMs + 1);
    const { token } = await createSession(app.deps.db, user.id, clock);
    const ids = await app.deps.db
      .selectFrom('sessions')
      .select('id')
      .where('user_id', '=', user.id)
      .execute();
    expect(ids).toEqual([{ id: hashToken(token) }]);
  });
});

describe('signOut', () => {
  it('revokes the session server-side and clears the cookie', async () => {
    const user = await insertUser(app.deps.db);
    const cookie = await app.sessionCookie(user.id);
    const res = await app.graphql(`mutation { signOut }`, undefined, { cookie }).expect(200);
    expect(gqlBody(res)).toEqual({ data: { signOut: true } });
    expect(setCookies(res).get(COOKIE)).toMatchObject({ value: '', maxAge: 0 });
    const left = await app.deps.db
      .selectFrom('sessions')
      .select('id')
      .where('user_id', '=', user.id)
      .execute();
    expect(left).toEqual([]);
    // A copy of the old cookie is worthless now.
    expect((await me(cookie)).me).toBeNull();
  });

  it('only revokes the session it was sent with', async () => {
    const user = await insertUser(app.deps.db);
    const laptop = await app.sessionCookie(user.id);
    const phone = await app.sessionCookie(user.id);
    await app.graphql(`mutation { signOut }`, undefined, { cookie: laptop }).expect(200);
    expect((await me(phone)).me?.id).toBe(user.id);
  });

  it('wins over a sliding refresh in the same request', async () => {
    const user = await insertUser(app.deps.db);
    const cookie = await app.sessionCookie(user.id);
    advance(SESSION_POLICY.touchIntervalMs * 2); // due for a slide
    const res = await app.graphql(`mutation { signOut }`, undefined, { cookie }).expect(200);
    const headers = res.headers['set-cookie'] as unknown as string[];
    expect(headers.filter((h) => h.startsWith(`${COOKIE}=`))).toHaveLength(1);
    expect(setCookies(res).get(COOKIE)?.maxAge).toBe(0);
  });
});

describe('chooseRole', () => {
  const CHOOSE = `mutation ($role: Role!) { chooseRole(role: $role) { id role } }`;

  it('sets the role after first sign-in and can switch it later', async () => {
    const user = await insertUser(app.deps.db, { role: null });
    const cookie = await app.sessionCookie(user.id);
    expect((await me(cookie)).me?.role).toBeNull();

    const chosen = gqlBody(await app.graphql(CHOOSE, { role: 'TENANT' }, { cookie }));
    expect(chosen).toEqual({ data: { chooseRole: { id: user.id, role: 'TENANT' } } });

    const switched = gqlBody(await app.graphql(CHOOSE, { role: 'LANDLORD' }, { cookie }));
    expect(switched.data).toEqual({ chooseRole: { id: user.id, role: 'LANDLORD' } });
  });

  it('applies to authorization on the very next request', async () => {
    const user = await insertUser(app.deps.db, { role: 'TENANT' });
    const cookie = await app.sessionCookie(user.id);
    const before = gqlBody(await app.graphql(`{ myListings { id } }`, undefined, { cookie }));
    expect(before.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');

    await app.graphql(CHOOSE, { role: 'LANDLORD' }, { cookie }).expect(200);
    const after = gqlBody(await app.graphql(`{ myListings { id } }`, undefined, { cookie }));
    const codes = (after.errors ?? []).map((e) => e.extensions?.code);
    expect(codes).not.toContain('FORBIDDEN');
    expect(codes).not.toContain('UNAUTHENTICATED');
  });

  it('rejects roles outside the enum', async () => {
    const user = await insertUser(app.deps.db, { role: null });
    const cookie = await app.sessionCookie(user.id);
    const body = gqlBody(await app.graphql(CHOOSE, { role: 'ADMIN' }, { cookie }));
    expect(body.errors?.[0]?.message).toMatch(/Role/);
    expect((await me(cookie)).me?.role).toBeNull();
  });
});
