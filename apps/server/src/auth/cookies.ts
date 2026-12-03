import { parseCookie, stringifySetCookie, type SetCookie } from 'cookie';
import type { Request, Response } from 'express';
import { z } from 'zod';

import { RETURN_TO_MAX_LENGTH } from '@wr/shared';

import type { Config } from '../config/env.js';
import { TOKEN_PATTERN } from './tokens.js';

/**
 * Both cookies are HttpOnly (no script access), SameSite=Lax (not sent on
 * cross-site POSTs, but sent on the top-level redirect back from Google),
 * Path=/ and, on https, Secure with the __Host- prefix.
 */
function attributes(config: Config): Omit<SetCookie, 'name' | 'value'> {
  return { httpOnly: true, secure: config.session.secureCookies, sameSite: 'lax', path: '/' };
}

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  return header ? parseCookie(header)[name] : undefined;
}

/**
 * Sets a cookie on the response, replacing any value for the same cookie set
 * earlier in this request (e.g. a sliding refresh followed by sign-out).
 */
export function setCookie(res: Response, name: string, serialized: string): void {
  const current = res.getHeader('Set-Cookie');
  const list = current === undefined ? [] : Array.isArray(current) ? current : [String(current)];
  res.setHeader('Set-Cookie', [...list.filter((c) => !c.startsWith(`${name}=`)), serialized]);
}

export function sessionCookie(config: Config, token: string, expiresAt: Date, now: Date): string {
  return stringifySetCookie({
    name: config.session.cookieName,
    value: token,
    ...attributes(config),
    expires: expiresAt,
    maxAge: Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 1000)),
  });
}

export function clearedCookie(config: Config, name: string): string {
  return stringifySetCookie({
    name,
    value: '',
    ...attributes(config),
    expires: new Date(0),
    maxAge: 0,
  });
}

// ── OAuth transaction ─────────────────────────────────────────────────────────

/** How long a sign-in may take between leaving for Google and coming back. */
export const OAUTH_TRANSACTION_TTL_MS = 10 * 60_000;

/**
 * What the callback needs to finish a sign-in started in this browser. Only the
 * server reads it (HttpOnly), and the __Host- prefix stops other subdomains from
 * planting one, so it needs no signature; the callback still validates every field.
 */
const OAuthTransactionSchema = z
  .object({
    state: z.string().regex(TOKEN_PATTERN),
    // RFC 7636 verifier alphabet and length.
    verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/),
    returnTo: z.string().max(RETURN_TO_MAX_LENGTH),
    issuedAt: z.number().int().nonnegative(),
  })
  .strict();

export type OAuthTransaction = z.infer<typeof OAuthTransactionSchema>;

export function transactionCookie(config: Config, transaction: OAuthTransaction): string {
  return stringifySetCookie({
    name: config.session.oauthCookieName,
    value: Buffer.from(JSON.stringify(transaction)).toString('base64url'),
    ...attributes(config),
    maxAge: OAUTH_TRANSACTION_TTL_MS / 1000,
  });
}

export function readTransaction(value: string | undefined): OAuthTransaction | null {
  if (!value || value.length > 2_048) return null;
  try {
    const decoded: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    const parsed = OAuthTransactionSchema.safeParse(decoded);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
