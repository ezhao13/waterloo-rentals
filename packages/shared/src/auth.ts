import { z } from 'zod';

import { ROLES } from './enums.js';
import { RETURN_TO_MAX_LENGTH } from './return-to.js';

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

/** POST /api/auth/dev-login (local development and E2E only). */
export const DevLoginInputSchema = z
  .object({
    /** The role the demo account gets; null sends it through role choice. */
    role: z.enum(ROLES).nullable(),
    /** Picks the demo account, so parallel E2E tests can each have their own. */
    handle: z
      .string()
      .regex(/^[a-z0-9-]{1,32}$/, 'use 1–32 lower-case letters, digits or hyphens')
      .optional(),
    returnTo: z.string().max(RETURN_TO_MAX_LENGTH).optional(),
  })
  .strict();
export type DevLoginInput = z.infer<typeof DevLoginInputSchema>;

export interface DevLoginResponse {
  /** Same-site path to continue to (the welcome page when no role is set yet). */
  redirectTo: string;
}
