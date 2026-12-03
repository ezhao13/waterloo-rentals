import { createSign, generateKeyPairSync, type KeyObject } from 'node:crypto';

import { http, HttpResponse } from 'msw';

/**
 * Google's token and certificate endpoints, served by msw at their real URLs, so
 * google-auth-library runs unmodified: it redeems the code over "HTTP" and
 * verifies RS256 ID tokens against the published PEM certificates.
 */
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v1/certs';

export const TEST_CLIENT_ID = 'wr-test-client.apps.googleusercontent.com';
export const TEST_CLIENT_SECRET = 'wr-test-client-secret';

const KEY_ID = 'wr-test-key';

export interface IdTokenOptions {
  claims?: Record<string, unknown>;
  /** Sign with a different key than the published one (forgery). */
  signWith?: KeyObject;
}

export function createFakeGoogle() {
  const signing = generateKeyPairSync('rsa', { modulusLength: 2048 });
  /** What the token endpoint answers for each authorization code. */
  const codes = new Map<string, IdTokenOptions | 'invalid_grant'>();
  const tokenRequests: URLSearchParams[] = [];

  function mintIdToken({ claims = {}, signWith = signing.privateKey }: IdTokenOptions = {}) {
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: 'RS256', kid: KEY_ID, typ: 'JWT' };
    const payload = {
      iss: 'https://accounts.google.com',
      aud: TEST_CLIENT_ID,
      azp: TEST_CLIENT_ID,
      sub: '110248495921238986420',
      email: 'ada.student@gmail.com',
      email_verified: true,
      name: 'Ada Student',
      picture: 'https://lh3.googleusercontent.com/a/test-picture',
      iat: now,
      exp: now + 3600,
      ...claims,
    };
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const signingInput = `${encode(header)}.${encode(payload)}`;
    const signature = createSign('RSA-SHA256').update(signingInput).sign(signWith);
    return `${signingInput}.${signature.toString('base64url')}`;
  }

  const handlers = [
    http.post(GOOGLE_TOKEN_URL, async ({ request }) => {
      const body = new URLSearchParams(await request.text());
      tokenRequests.push(body);
      const code = body.get('code') ?? '';
      const outcome = codes.get(code);
      // Like Google, an authorization code can be redeemed once.
      codes.delete(code);
      if (outcome === undefined || outcome === 'invalid_grant') {
        return HttpResponse.json(
          { error: 'invalid_grant', error_description: 'Bad Request' },
          { status: 400 },
        );
      }
      return HttpResponse.json({
        access_token: 'ya29.test-access-token',
        expires_in: 3599,
        token_type: 'Bearer',
        scope: 'openid https://www.googleapis.com/auth/userinfo.email',
        id_token: mintIdToken(outcome),
      });
    }),
    http.get(GOOGLE_CERTS_URL, () =>
      HttpResponse.json(
        { [KEY_ID]: signing.publicKey.export({ type: 'spki', format: 'pem' }).toString() },
        { headers: { 'Cache-Control': 'public, max-age=3600' } },
      ),
    ),
  ];

  return { handlers, codes, tokenRequests };
}

/** A key Google never published, for forged tokens. */
export function strangerKey(): KeyObject {
  return generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
}
