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
  /** Rate-limit identity: the user id when signed in, else a hash of the client IP. */
  clientKey: string;
}
