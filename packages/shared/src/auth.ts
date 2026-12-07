/**
 * Header every state-changing request from the SPA carries. Browsers can't add a
 * custom header to a cross-site request without a CORS preflight, which this API
 * never grants, so a forged form post or <img> request can't include it.
 */
export const CSRF_HEADER = 'x-wr-csrf';

export const AUTH_ROUTES = {
  googleStart: '/api/auth/google/start',
  googleCallback: '/api/auth/google/callback',
  devLogin: '/api/auth/dev-login',
} as const;

/** Why the server sent someone back to /sign-in?error=… (the page explains each). */
export const SIGN_IN_ERRORS = [
  'cancelled',
  'expired',
  'failed',
  'unverified',
  'unavailable',
  'rate_limited',
] as const;
export type SignInError = (typeof SIGN_IN_ERRORS)[number];

export interface DevLoginResponse {
  /** Same-site path to continue to (the welcome page when no role is set yet). */
  redirectTo: string;
}
