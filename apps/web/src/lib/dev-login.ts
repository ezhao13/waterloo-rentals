import { AUTH_ROUTES, CSRF_HEADER, type DevLoginInput, type DevLoginResponse } from '@wr/shared';

import { ApiError } from './graphql';

/**
 * Passwordless demo sign-in (only offered when the server says it is enabled:
 * local development and E2E runs, never production). Resolves to where to go next.
 */
export async function devLogin(input: DevLoginInput): Promise<string> {
  let response: Response;
  try {
    response = await fetch(AUTH_ROUTES.devLogin, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', [CSRF_HEADER]: '1' },
      body: JSON.stringify(input),
    });
  } catch {
    throw new ApiError(
      'Couldn’t reach the server. Check your connection and try again.',
      'NETWORK',
    );
  }
  if (response.status === 429) {
    const retryAfter = Number(response.headers.get('Retry-After')) || null;
    throw new ApiError('Too many sign-in attempts.', 'RATE_LIMITED', {}, retryAfter);
  }
  if (response.status === 404) {
    throw new ApiError('Developer sign-in is switched off on this server.', 'NOT_FOUND');
  }
  if (!response.ok) {
    throw new ApiError(
      'Something went wrong on our side. Try again in a moment.',
      'INTERNAL_SERVER_ERROR',
    );
  }
  const body = (await response.json()) as DevLoginResponse;
  return body.redirectTo;
}
