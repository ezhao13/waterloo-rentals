import { z } from 'zod';

import { ROLES } from './enums.js';
import { RETURN_TO_MAX_LENGTH } from './return-to.js';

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
