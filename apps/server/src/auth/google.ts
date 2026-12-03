import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { z } from 'zod';

import type { GoogleProfile } from '../modules/users/users.js';

export const GOOGLE_CALLBACK_PATH = '/api/auth/google/callback';
export const GOOGLE_SCOPES = ['openid', 'email', 'profile'];

export type GoogleFailure = 'exchange_failed' | 'invalid_token' | 'email_unverified';

/**
 * A sign-in Google did not complete. `detail` is safe to log: it never contains
 * the code, tokens or client secret (library errors can carry all three, so they
 * are reduced to their first clause and never logged whole).
 */
export class GoogleSignInError extends Error {
  constructor(
    readonly reason: GoogleFailure,
    readonly detail: string,
  ) {
    super(`Google sign-in failed: ${reason}`);
    this.name = 'GoogleSignInError';
  }
}

function safeDetail(error: unknown): string {
  const message = error instanceof Error ? error.message : 'unknown error';
  // e.g. "Invalid token signature: <the token>" → "Invalid token signature"
  return (message.split(':')[0] ?? '').slice(0, 120);
}

/** Claims we rely on, checked after the library has verified signature, iss, aud and exp. */
const IdTokenClaims = z.object({
  sub: z.string().min(1).max(255),
  email: z.email().max(254),
  email_verified: z.boolean(),
  name: z.string().optional(),
  picture: z.string().optional(),
});

function displayName(name: string | undefined, email: string): string {
  const trimmed = name?.trim().slice(0, 120);
  return trimmed || (email.split('@')[0] ?? email).slice(0, 120);
}

function avatarUrl(picture: string | undefined): string | null {
  if (!picture || picture.length > 2_048) return null;
  try {
    return new URL(picture).protocol === 'https:' ? picture : null;
  } catch {
    return null;
  }
}

/**
 * The most a sign-in may spend talking to Google, leaving room for the database work
 * after it inside the 30 s function limit on Vercel. The library's own timeouts are per
 * attempt and it retries, so only an overall deadline puts a bound on the total.
 */
export const GOOGLE_DEADLINE_MS = 20_000;

function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new GoogleSignInError('exchange_failed', `no answer from Google within ${ms} ms`));
    }, ms);
  });
  // A late answer is ignored: the race has already settled.
  return Promise.race([work, deadline]).finally(() => clearTimeout(timer));
}

export interface GoogleSignIn {
  redirectUri: string;
  authorizationUrl(input: { state: string; codeChallenge: string }): string;
  /** Exchanges the code (with the PKCE verifier) and verifies the ID token. */
  identify(code: string, codeVerifier: string): Promise<GoogleProfile>;
}

/**
 * Google OAuth 2.0 authorization code flow with PKCE, as a confidential web
 * client: the code is redeemed server-side with the client secret, and the ID
 * token is verified against Google's published keys (signature, `iss`, `aud`,
 * `exp`) by google-auth-library before any claim is read.
 */
export function createGoogleSignIn(
  credentials: { clientId: string; clientSecret: string },
  appOrigin: string,
  { deadlineMs = GOOGLE_DEADLINE_MS }: { deadlineMs?: number } = {},
): GoogleSignIn {
  const redirectUri = `${appOrigin}${GOOGLE_CALLBACK_PATH}`;
  const client = new OAuth2Client({
    ...credentials,
    redirectUri,
    // By default the library retries 3 times with no timeout. With 5 s per attempt
    // and one retry, the code exchange and (on a cold instance) the certificate
    // fetch can both retry once within the deadline.
    transporterOptions: { timeout: 5_000, retryConfig: { retry: 1 } },
  });

  async function exchange(code: string, codeVerifier: string): Promise<GoogleProfile> {
    let idToken: string | null | undefined;
    try {
      const { tokens } = await client.getToken({ code, codeVerifier, redirect_uri: redirectUri });
      idToken = tokens.id_token;
    } catch (error) {
      throw new GoogleSignInError('exchange_failed', safeDetail(error));
    }
    if (!idToken) throw new GoogleSignInError('exchange_failed', 'no id_token in the response');

    let payload: unknown;
    try {
      const ticket = await client.verifyIdToken({ idToken, audience: credentials.clientId });
      payload = ticket.getPayload();
    } catch (error) {
      throw new GoogleSignInError('invalid_token', safeDetail(error));
    }
    const claims = IdTokenClaims.safeParse(payload);
    if (!claims.success)
      throw new GoogleSignInError('invalid_token', 'missing or malformed claims');
    if (!claims.data.email_verified) {
      throw new GoogleSignInError('email_unverified', 'email_verified is false');
    }
    const { sub, email, name, picture } = claims.data;
    return { sub, email, name: displayName(name, email), avatarUrl: avatarUrl(picture) };
  }

  return {
    redirectUri,

    authorizationUrl({ state, codeChallenge }) {
      return client.generateAuthUrl({
        scope: GOOGLE_SCOPES,
        state,
        code_challenge: codeChallenge,
        code_challenge_method: CodeChallengeMethod.S256,
        access_type: 'online',
        prompt: 'select_account',
      });
    },

    identify(code, codeVerifier) {
      return withDeadline(exchange(code, codeVerifier), deadlineMs);
    },
  };
}
