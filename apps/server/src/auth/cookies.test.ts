import { parseSetCookie } from 'cookie';
import type { Response } from 'express';
import { describe, expect, it } from 'vitest';

import { parseEnv } from '../config/env.js';
import {
  clearedCookie,
  readTransaction,
  sessionCookie,
  setCookie,
  transactionCookie,
  type OAuthTransaction,
} from './cookies.js';
import { randomToken } from './tokens.js';

const BASE = { DATABASE_URL: 'postgres://wr:wr@localhost:5432/wr' };
const https = parseEnv({ ...BASE, APP_URL: 'https://waterloo-rentals.example' });
const local = parseEnv({ ...BASE, APP_URL: 'http://localhost:5173' });

const now = new Date('2027-01-10T12:00:00Z');
const in30Days = new Date(now.getTime() + 30 * 24 * 3600_000);

describe('session cookie', () => {
  it('is a __Host- cookie on https: Secure, HttpOnly, SameSite=Lax, Path=/', () => {
    const cookie = parseSetCookie(sessionCookie(https, 'token-value', in30Days, now));
    expect(cookie).toMatchObject({
      name: '__Host-wr_session',
      value: 'token-value',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 3600,
    });
    expect(cookie.domain).toBeUndefined(); // host-only, as __Host- requires
    expect(cookie.expires?.toISOString()).toBe(in30Days.toISOString());
  });

  it('drops Secure and the prefix on http://localhost', () => {
    const cookie = parseSetCookie(sessionCookie(local, 'token-value', in30Days, now));
    expect(cookie.name).toBe('wr_session');
    expect(cookie.secure).toBeFalsy();
    expect(cookie.httpOnly).toBe(true);
  });

  it('clears with an empty value that has already expired', () => {
    const cookie = parseSetCookie(clearedCookie(https, '__Host-wr_session'));
    expect(cookie).toMatchObject({ name: '__Host-wr_session', value: '', maxAge: 0, path: '/' });
  });
});

describe('setCookie', () => {
  function fakeResponse() {
    const headers = new Map<string, unknown>();
    const res = {
      getHeader: (name: string) => headers.get(name.toLowerCase()),
      setHeader: (name: string, value: unknown) => headers.set(name.toLowerCase(), value),
    };
    return { res: res as unknown as Response, headers };
  }

  it('replaces an earlier value for the same cookie and keeps the others', () => {
    const { res, headers } = fakeResponse();
    setCookie(res, 'wr_session', 'wr_session=refreshed; Path=/');
    setCookie(res, 'wr_oauth', 'wr_oauth=; Max-Age=0');
    setCookie(res, 'wr_session', 'wr_session=; Max-Age=0');
    expect(headers.get('set-cookie')).toEqual(['wr_oauth=; Max-Age=0', 'wr_session=; Max-Age=0']);
  });
});

describe('OAuth transaction cookie', () => {
  const transaction: OAuthTransaction = {
    state: randomToken(),
    verifier: randomToken(),
    returnTo: '/listings/abc?x=1',
    issuedAt: now.getTime(),
  };

  it('round-trips and expires after ten minutes', () => {
    const cookie = parseSetCookie(transactionCookie(https, transaction));
    expect(cookie).toMatchObject({
      name: '__Host-wr_oauth',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 600,
    });
    expect(readTransaction(cookie.value)).toEqual(transaction);
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['not base64 JSON', '%%%'],
    ['JSON but not an object', Buffer.from('"hello"').toString('base64url')],
    ['a short state', encode({ ...transaction, state: 'short' })],
    [
      'a verifier with forbidden characters',
      encode({ ...transaction, verifier: `${'a'.repeat(42)}!` }),
    ],
    ['a non-numeric issuedAt', encode({ ...transaction, issuedAt: 'yesterday' })],
    ['an extra field', encode({ ...transaction, userId: 'someone-else' })],
    ['an oversized value', 'a'.repeat(3_000)],
  ])('rejects a value that is %s', (_label, value) => {
    expect(readTransaction(value)).toBeNull();
  });
});

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}
