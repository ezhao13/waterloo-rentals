import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CSRF_HEADER, GRAPHQL_LIMITS } from '../../src/graphql/yoga.js';
import { createTestApp, gqlBody, type TestApp } from '../helpers/test-app.js';

let app: TestApp;
beforeAll(async () => {
  app = await createTestApp();
});
afterAll(async () => {
  await app.close();
});

describe('HTTP shell', () => {
  it('reports health of Postgres and Redis', async () => {
    const res = await app.request.get('/api/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'ok', redis: 'ok' });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('sends security headers and a request id, and hides the framework', async () => {
    const res = await app.request.get('/api/health');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['x-request-id']).toMatch(/^[\w:.-]+$/);
    expect(res.headers['x-powered-by']).toBeUndefined();
    // http://localhost: no HSTS (it would pin the browser to https for localhost).
    expect(res.headers['strict-transport-security']).toBeUndefined();
  });

  it('answers unknown API paths with JSON 404', async () => {
    const res = await app.request.get('/api/nope').expect(404);
    expect(res.body).toEqual({ error: 'not_found' });
  });

  it('rejects oversized and malformed JSON bodies as client errors', async () => {
    const big = JSON.stringify({ query: `{ landmarks { id } }`, pad: 'x'.repeat(70_000) });
    await app.request
      .post('/api/graphql')
      .set('Content-Type', 'application/json')
      .send(big)
      .expect(413);
    const res = await app.request
      .post('/api/graphql')
      .set('Content-Type', 'application/json')
      .send('{"query": ')
      .expect(400);
    expect(res.body).toEqual({ error: 'bad_request' });
  });

  it('accepts only JSON request bodies on the GraphQL endpoint', async () => {
    // Yoga would parse these itself, without the 64 kB limit above.
    const bodies: [string, string][] = [
      ['application/graphql+json', JSON.stringify({ query: '{ landmarks { id } }' })],
      ['application/graphql', '{ landmarks { id } }'],
      ['multipart/form-data; boundary=wr', '--wr\r\n\r\n{}\r\n--wr--'],
      ['text/plain', JSON.stringify({ query: '{ landmarks { id } }' })],
    ];
    for (const [type, body] of bodies) {
      const res = await app.request
        .post('/api/graphql')
        .set('Content-Type', type)
        .set(CSRF_HEADER, '1')
        .send(body);
      expect(res.status, type).toBe(415);
      expect(res.body, type).toEqual({ error: 'unsupported_media_type' });
    }
  });

  it('grants other origins no CORS access', async () => {
    const preflight = await app.request
      .options('/api/graphql')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', `content-type,${CSRF_HEADER}`);
    const res = await app.graphql('{ me { id } }').set('Origin', 'https://evil.example');
    for (const headers of [preflight.headers, res.headers]) {
      expect(headers['access-control-allow-origin']).toBeUndefined();
      expect(headers['access-control-allow-credentials']).toBeUndefined();
      expect(headers['access-control-allow-headers']).toBeUndefined();
    }
  });
});

describe('GraphQL endpoint', () => {
  it('serves public queries', async () => {
    const res = await app
      .graphql(`{ landmarks { id shortName location { lat lng } } neighbourhoods { id } }`)
      .expect(200);
    const body = gqlBody<{
      landmarks: Array<{ id: string; shortName: string }>;
      neighbourhoods: Array<{ id: string }>;
    }>(res);
    expect(body.errors).toBeUndefined();
    expect(body.data?.landmarks).toHaveLength(5);
    expect(body.data?.landmarks[0]).toMatchObject({ id: 'UWATERLOO', shortName: 'UW' });
    expect(body.data?.neighbourhoods.length).toBeGreaterThan(10);
  });

  it('serves each neighbourhood with its distances to the landmarks, nearest first', async () => {
    const res = await app
      .graphql(
        `{ neighbourhoods { id centre { lat lng } distances { km walkMinutes landmark { id } } } }`,
      )
      .expect(200);
    const body = gqlBody<{
      neighbourhoods: Array<{
        id: string;
        centre: { lat: number; lng: number };
        distances: Array<{ km: number; walkMinutes: number; landmark: { id: string } }>;
      }>;
    }>(res);
    expect(body.errors).toBeUndefined();
    const uptown = body.data?.neighbourhoods.find((n) => n.id === 'uptown');
    expect(uptown?.centre).toEqual({ lat: 43.4655, lng: -80.5228 });
    expect(uptown?.distances).toHaveLength(5);
    expect(uptown?.distances[0]).toMatchObject({ landmark: { id: 'UPTOWN_WATERLOO' } });
    expect(uptown?.distances[0]?.km).toBeLessThan(0.1);
  });

  it('returns null for `me` when signed out', async () => {
    const res = await app.graphql(`{ me { id email } }`).expect(200);
    expect(res.body).toEqual({ data: { me: null } });
  });

  it.each([
    ['myBookings', `{ myBookings { id } }`],
    ['myListings', `{ myListings { id } }`],
    ['booking', `{ booking(id: "x") { id } }`],
    ['signOut', `mutation { signOut }`],
    ['startCheckout', `mutation { startCheckout(listingId: "x") { url } }`],
  ])('rejects %s without a session as UNAUTHENTICATED', async (_name, query) => {
    const body = gqlBody(await app.graphql(query).expect(200));
    expect(body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
    // Non-null fields null out `data`; nullable ones come back as null. No data either way.
    expect(Object.values(body.data ?? {}).every((v) => v === null)).toBe(true);
  });

  it('blocks cross-site-able requests that lack the CSRF header', async () => {
    const query = encodeURIComponent('{ landmarks { id } }');
    await app.request.get(`/api/graphql?query=${query}`).expect(403);
    await app.request
      .post('/api/graphql')
      .set('Content-Type', 'application/x-www-form-urlencoded')
      .send(`query=${query}`)
      .expect(415);
  });

  it('enforces the alias limit', async () => {
    const fields = Array.from(
      { length: GRAPHQL_LIMITS.aliases + 1 },
      (_, i) => `a${i}: landmarks { id }`,
    );
    const body = gqlBody(await app.graphql(`{ ${fields.join(' ')} }`));
    expect(body.errors?.[0]?.message).toMatch(/aliases/i);
  });

  it('enforces the token limit', async () => {
    const fields = Array.from({ length: GRAPHQL_LIMITS.tokens + 100 }, () => 'id').join(' ');
    const body = gqlBody(await app.graphql(`{ landmarks { ${fields} } }`));
    expect(body.errors?.[0]?.message).toMatch(/token/i);
  });

  it('validates scalar input', async () => {
    const body = gqlBody(
      await app.graphql(
        `query ($f: SearchFiltersInput) { listings(filters: $f) { pageInfo { hasNextPage } } }`,
        { f: { moveInFrom: '2027-02-30' } },
      ),
    );
    expect(body.errors?.[0]?.message).toMatch(/YYYY-MM-DD/);
  });
});

describe('GraphQL in production mode', () => {
  let prod: TestApp;
  beforeAll(async () => {
    prod = await createTestApp({
      NODE_ENV: 'production',
      APP_URL: 'https://waterloo-rentals.example',
      GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'test-client-secret',
      STRIPE_SECRET_KEY: 'sk_test_unit',
      STRIPE_WEBHOOK_SECRET: 'whsec_unit',
    });
  });
  afterAll(async () => {
    await prod.close();
  });

  it('disables introspection and field suggestions', async () => {
    const introspection = gqlBody(await prod.graphql(`{ __schema { types { name } } }`));
    expect(introspection.errors?.[0]?.message).toMatch(/introspection/i);
    const typo = await prod.graphql(`{ landmark { id } }`);
    expect(JSON.stringify(typo.body)).not.toMatch(/did you mean/i);
  });

  it('adds HSTS for https origins', async () => {
    const res = await prod.request.get('/api/health');
    expect(res.headers['strict-transport-security']).toContain('max-age=');
  });
});

describe('GraphQL rate limit', () => {
  let limited: TestApp;
  beforeAll(async () => {
    limited = await createTestApp({ RATE_LIMIT_GRAPHQL_PER_MINUTE: '2' });
  });
  afterAll(async () => {
    await limited.close();
  });

  it('answers 429 with Retry-After and a RATE_LIMITED error once the window is full', async () => {
    await limited.graphql(`{ landmarks { id } }`).expect(200);
    await limited.graphql(`{ landmarks { id } }`).expect(200);
    const res = await limited.graphql(`{ landmarks { id } }`).expect(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(gqlBody(res).errors?.[0]?.extensions).toMatchObject({ code: 'RATE_LIMITED' });
  });
});
