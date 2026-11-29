import type { UserRow } from '../db/types.js';

declare global {
  namespace Express {
    interface Request {
      /** Signed-in user, set by the session middleware (null when signed out). */
      viewer: UserRow | null;
      /** Rate-limit identity: `user:<id>` or `ip:<hash>`. */
      clientKey: string;
    }
  }
}

export {};
