import { describe, expect, it } from 'vitest';

import { nextPath } from './routes.js';

describe('nextPath after sign-in', () => {
  it('goes to returnTo once a role is chosen', () => {
    expect(nextPath({ role: 'TENANT' }, '/listings/abc')).toBe('/listings/abc');
  });

  it('goes through role choice first, carrying returnTo along', () => {
    expect(nextPath({ role: null }, '/')).toBe('/welcome');
    expect(nextPath({ role: null }, '/listings/abc?x=1')).toBe(
      '/welcome?returnTo=%2Flistings%2Fabc%3Fx%3D1',
    );
  });
});
