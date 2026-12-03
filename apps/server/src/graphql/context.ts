import type { Request, Response } from 'express';

import type { UserRow } from '../db/types.js';
import type { AppDeps } from '../deps.js';

export interface GraphQLContext {
  req: Request;
  res: Response;
  deps: AppDeps;
  requestId: string;
  /** The signed-in user, or null. Loaded from the session cookie per request. */
  viewer: UserRow | null;
  /** The session behind `viewer` (its token hash), so sign-out can revoke it. */
  sessionId: string | null;
  /** Rate-limit identity: the user id when signed in, else a hash of the client IP. */
  clientKey: string;
}
