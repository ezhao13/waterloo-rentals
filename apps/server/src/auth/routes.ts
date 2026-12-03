import { randomBytes } from 'node:crypto';

import express, { type Request, type RequestHandler, type Response, type Router } from 'express';
import { z } from 'zod';

import {
  CSRF_HEADER,
  DevLoginInputSchema,
  safeReturnTo,
  type DevLoginResponse,
  type Role,
  type SignInError,
} from '@wr/shared';

import { isUniqueViolation } from '../db/errors.js';
import type { UserRow } from '../db/types.js';
import type { AppDeps } from '../deps.js';
import { upsertDevUser, upsertGoogleUser } from '../modules/users/users.js';
import type { RateLimitRule } from '../redis/rate-limit.js';
import {
  clearedCookie,
  OAUTH_TRANSACTION_TTL_MS,
  readCookie,
  readTransaction,
  sessionCookie,
  setCookie,
  transactionCookie,
} from './cookies.js';
import { createGoogleSignIn, GoogleSignInError } from './google.js';
import { loadSession } from './middleware.js';
import { createSession, revokeSession } from './sessions.js';
import { pkcePair, randomToken, safeEqual } from './tokens.js';

/** Mounted at /api/auth. */
export const AUTH_MOUNT = '/api/auth';

/** Google adds scope/authuser/prompt/hd too; only these are read. Repeated params fail. */
const CallbackQuery = z.object({
  code: z.string().min(1).max(2_048).optional(),
  state: z.string().max(256).optional(),
  error: z.string().max(256).optional(),
});

/** Where to send someone back to when sign-in did not work. */
function signInPath(error: SignInError, returnTo: string): string {
  const params = new URLSearchParams({ error });
  if (returnTo !== '/') params.set('returnTo', returnTo);
  return `/sign-in?${params.toString()}`;
}

/** Where a signed-in user goes next: role choice first if they haven't made it. */
export function nextPath(user: Pick<UserRow, 'role'>, returnTo: string): string {
  if (user.role) return returnTo;
  return returnTo === '/' ? '/welcome' : `/welcome?${new URLSearchParams({ returnTo }).toString()}`;
}

function devHandle(role: Role | null): string {
  if (role === 'TENANT') return 'demo-tenant';
  if (role === 'LANDLORD') return 'demo-landlord';
  // A fresh account each time, so role choice can be tried again and again.
  return `demo-new-${randomBytes(3).toString('hex')}`;
}

const requireCsrfHeader: RequestHandler = (req, res, next) => {
  if (req.get(CSRF_HEADER)) {
    next();
    return;
  }
  res.status(403).json({ error: 'csrf_header_required' });
};

/**
 * Sign-in routes:
 *   GET  /api/auth/google/start?returnTo=/path   → Google consent screen
 *   GET  /api/auth/google/callback               → session cookie, then returnTo or /welcome
 *   POST /api/auth/dev-login                     → only when config.devLoginEnabled
 * Sign-out and role choice are GraphQL mutations (signOut, chooseRole).
 */
export function createAuthRouter(deps: AppDeps): Router {
  const { config, db } = deps;
  const google = config.google ? createGoogleSignIn(config.google, config.appOrigin) : null;
  const rule: RateLimitRule = {
    name: 'auth',
    limit: config.rateLimits.authPer10Min,
    windowMs: 10 * 60_000,
  };
  const router = express.Router();

  // Responses here set cookies or carry one-time codes: never cache them.
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Per client address, before any database work. Page navigations (GET) go back
  // to the sign-in page with an explanation; API calls get a 429.
  router.use(async (req, res, next) => {
    const result = await deps.limiter.hit(rule, req.ipKey);
    if (result.allowed) {
      next();
      return;
    }
    const retryAfterSeconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
    res.setHeader('Retry-After', String(retryAfterSeconds));
    if (req.method === 'GET') {
      res.redirect(302, signInPath('rate_limited', safeReturnTo(req.query.returnTo)));
      return;
    }
    res.status(429).json({ error: 'rate_limited', retryAfterSeconds });
  });

  router.use(loadSession(deps));

  /** A new session for `user`, replacing any session this browser already had. */
  async function startSession(req: Request, res: Response, user: UserRow): Promise<void> {
    // A fresh session id at every sign-in rules out session fixation.
    if (req.sessionId) await revokeSession(db, req.sessionId);
    const now = deps.now();
    const { token, session } = await createSession(db, user.id, now);
    setCookie(res, config.session.cookieName, sessionCookie(config, token, session.expiresAt, now));
  }

  router.get('/google/start', (req, res) => {
    const returnTo = safeReturnTo(req.query.returnTo);
    if (!google) {
      res.redirect(302, signInPath('unavailable', returnTo));
      return;
    }
    const state = randomToken();
    const { verifier, challenge } = pkcePair();
    setCookie(
      res,
      config.session.oauthCookieName,
      transactionCookie(config, { state, verifier, returnTo, issuedAt: deps.now().getTime() }),
    );
    res.redirect(302, google.authorizationUrl({ state, codeChallenge: challenge }));
  });

  router.get('/google/callback', async (req, res) => {
    const cookieName = config.session.oauthCookieName;
    const transaction = readTransaction(readCookie(req, cookieName));
    // One attempt per transaction: the cookie goes whatever happens next.
    setCookie(res, cookieName, clearedCookie(config, cookieName));
    const returnTo = safeReturnTo(transaction?.returnTo);
    const fail = (error: SignInError, reason: string) => {
      req.log.warn({ reason }, 'google sign-in did not complete');
      res.redirect(302, signInPath(error, returnTo));
    };

    if (!google) {
      fail('unavailable', 'google_not_configured');
      return;
    }
    const query = CallbackQuery.safeParse(req.query);
    if (!query.success) {
      fail('failed', 'malformed_callback');
      return;
    }
    const { code, state, error } = query.data;
    if (error !== undefined) {
      fail(
        error === 'access_denied' ? 'cancelled' : 'failed',
        `google_error:${error.slice(0, 40)}`,
      );
      return;
    }
    if (!code || !state) {
      fail('failed', 'missing_code_or_state');
      return;
    }
    if (!transaction) {
      fail('expired', 'no_transaction_cookie');
      return;
    }
    if (deps.now().getTime() - transaction.issuedAt > OAUTH_TRANSACTION_TTL_MS) {
      fail('expired', 'transaction_expired');
      return;
    }
    // CSRF: the state Google echoed must be the one this browser was given.
    if (!safeEqual(transaction.state, state)) {
      fail('expired', 'state_mismatch');
      return;
    }

    let user: UserRow;
    try {
      const profile = await google.identify(code, transaction.verifier);
      user = await upsertGoogleUser(db, profile);
    } catch (caught) {
      if (caught instanceof GoogleSignInError) {
        req.log.warn({ detail: caught.detail }, 'google rejected the sign-in');
        fail(caught.reason === 'email_unverified' ? 'unverified' : 'failed', caught.reason);
        return;
      }
      // Another account already uses this email address (matched on Google id, never email).
      if (isUniqueViolation(caught, 'users_email_key')) {
        fail('failed', 'email_in_use');
        return;
      }
      throw caught;
    }

    await startSession(req, res, user);
    req.log.info({ userId: user.id, method: 'google' }, 'signed in');
    res.redirect(302, nextPath(user, returnTo));
  });

  if (config.devLoginEnabled) {
    router.post(
      '/dev-login',
      requireCsrfHeader,
      express.json({ limit: '1kb' }),
      async (req, res) => {
        const input = DevLoginInputSchema.safeParse(req.body ?? {});
        if (!input.success) {
          res.status(400).json({ error: 'bad_request' });
          return;
        }
        const { role } = input.data;
        const user = await upsertDevUser(db, {
          handle: input.data.handle ?? devHandle(role),
          role,
        });
        if (!user) {
          res.status(409).json({ error: 'not_a_demo_account' });
          return;
        }
        await startSession(req, res, user);
        req.log.info({ userId: user.id, method: 'dev-login' }, 'signed in');
        const body: DevLoginResponse = {
          redirectTo: nextPath(user, safeReturnTo(input.data.returnTo)),
        };
        res.json(body);
      },
    );
  }

  return router;
}
