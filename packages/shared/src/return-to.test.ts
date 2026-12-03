import { describe, expect, it } from 'vitest';

import { RETURN_TO_MAX_LENGTH, safeReturnTo } from './return-to.js';

describe('safeReturnTo', () => {
  it.each([
    ['/', '/'],
    [
      '/listings/0b6e6a52-6a4f-4a8e-9a2e-6c1f0f3e2d11',
      '/listings/0b6e6a52-6a4f-4a8e-9a2e-6c1f0f3e2d11',
    ],
    ['/?q=2-bed%20under%20%241000', '/?q=2-bed%20under%20%241000'],
    ['/about#test-cards', '/about#test-cards'],
    ['/landlord/listings/new', '/landlord/listings/new'],
    // Normalised, then returned in that form.
    ['/a/./b/../c', '/a/c'],
    ['/listings/../about', '/about'],
  ])('keeps the same-site path %s', (input, expected) => {
    expect(safeReturnTo(input)).toBe(expected);
  });

  it.each([
    // Other origins, however they are spelled.
    'https://evil.example',
    'http://evil.example/path',
    '//evil.example',
    '//evil.example/path',
    '///evil.example',
    '/\\evil.example',
    '\\\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    // Normalising these yields "//evil.example…", which is protocol-relative.
    '/.//evil.example/phish',
    '/..//evil.example',
    '/%2e//evil.example',
    '/%2e%2e//evil.example',
    '/a/..//evil.example?q=1',
    '/listings/../..//evil.example',
    ' /listings',
    'javascript:alert(1)',
    'data:text/html,hi',
    'listings/1',
    // The API and the sign-in steps are never destinations.
    '/api/auth/google/start',
    '/api',
    '/a/../api/graphql',
    '/%2e%2e/api/graphql',
    '/sign-in',
    '/sign-in?error=failed',
    '/welcome?returnTo=/about',
    // Not a usable string.
    '',
    `/${'a'.repeat(RETURN_TO_MAX_LENGTH)}`,
    // Short enough as typed, but percent-encoding makes it six times longer.
    `/${'é'.repeat(200)}`,
  ])('rejects %j', (input) => {
    expect(safeReturnTo(input)).toBe('/');
  });

  it('only ever returns a same-site path that it would return unchanged', () => {
    const SEGMENTS = ['', '.', '..', '%2e', '%2E%2e', 'a', 'evil.example', 'api', '?x', '#y'];
    const site = 'https://waterloo-rentals.test';
    let checked = 0;
    const visit = (path: string, depth: number) => {
      const result = safeReturnTo(path);
      checked += 1;
      if (result !== '/') {
        expect(result, path).toMatch(/^\/(?!\/)/);
        expect(new URL(result, site).origin, path).toBe(site);
        expect(safeReturnTo(result), path).toBe(result);
      }
      if (depth === 0) return;
      for (const segment of SEGMENTS) visit(`${path}/${segment}`, depth - 1);
    };
    for (const segment of SEGMENTS) visit(`/${segment}`, 3);
    expect(checked).toBe(SEGMENTS.length * (1 + 10 + 100 + 1000));
  });

  it('rejects non-strings', () => {
    for (const value of [undefined, null, 42, ['/about'], { path: '/about' }]) {
      expect(safeReturnTo(value)).toBe('/');
    }
  });

  it('allows paths that merely start with a blocked word', () => {
    expect(safeReturnTo('/apis-explained')).toBe('/apis-explained');
    expect(safeReturnTo('/welcome-pack')).toBe('/welcome-pack');
  });

  it('uses the given fallback', () => {
    expect(safeReturnTo('https://evil.example', '/account')).toBe('/account');
  });
});
