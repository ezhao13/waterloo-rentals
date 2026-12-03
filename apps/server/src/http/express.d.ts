import type { UserRow } from '../db/types.js';

declare global {
  namespace Express {
    interface Request {
      /** Signed-in user, set by the session middleware (null when signed out). */
      viewer: UserRow | null;
      /** Id (token hash) of the session behind `viewer`, for sign-out. */
      sessionId: string | null;
      /** Rate-limit identity of the client address: `ip:<hash>`. */
      ipKey: string;
      /** Rate-limit identity of the caller: `user:<id>` when signed in, else `ipKey`. */
      clientKey: string;
    }
  }
}

export {};
