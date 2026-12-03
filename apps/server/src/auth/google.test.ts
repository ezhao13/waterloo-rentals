import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createGoogleSignIn, GoogleSignInError } from './google.js';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';

// Google's token endpoint accepts the connection and then never answers, until the
// suite ends and lets the stranded requests go.
let release: () => void = () => {};
const stalled = new Promise<void>((resolve) => {
  release = resolve;
});
let tokenRequests = 0;
const network = setupServer(
  http.post(TOKEN_URL, async () => {
    tokenRequests += 1;
    await stalled;
    return HttpResponse.error();
  }),
);

beforeAll(() =>
  network.listen({
    onUnhandledFrame({ defaults }) {
      defaults.error();
    },
  }),
);
afterAll(() => {
  release();
  network.close();
});

describe('Google sign-in', () => {
  it('gives up at its deadline when Google does not answer', async () => {
    const google = createGoogleSignIn(
      { clientId: 'wr-test-client.apps.googleusercontent.com', clientSecret: 'wr-test-secret' },
      'http://localhost:4000',
      { deadlineMs: 50 },
    );

    const started = performance.now();
    const failure = await google.identify('4/0-test-code', 'verifier').catch((e: unknown) => e);

    expect(failure).toBeInstanceOf(GoogleSignInError);
    expect(failure).toMatchObject({ reason: 'exchange_failed' });
    expect((failure as GoogleSignInError).detail).toMatch(/no answer from Google/);
    expect(performance.now() - started).toBeLessThan(2_000);
    expect(tokenRequests).toBe(1);
  });
});
