import type { RequestHandler } from 'express';

import type { AppDeps } from '../deps.js';
import { clearedCookie, readCookie, sessionCookie, setCookie } from './cookies.js';
import { findSession, needsTouch, touchSession } from './sessions.js';

/**
 * Resolves the session cookie to `req.viewer` (or leaves it null). A cookie that
 * no longer matches a live session is cleared. Live sessions slide forward at
 * most once per touch interval, and the cookie's Max-Age slides with them.
 */
export function loadSession(deps: AppDeps): RequestHandler {
  const { config, db } = deps;
  const name = config.session.cookieName;
  return async (req, res, next) => {
    const token = readCookie(req, name);
    if (token === undefined) {
      next();
      return;
    }
    const now = deps.now();
    const found = await findSession(db, token, now);
    if (!found) {
      setCookie(res, name, clearedCookie(config, name));
      next();
      return;
    }
    req.viewer = found.user;
    req.sessionId = found.session.id;
    req.clientKey = `user:${found.user.id}`;
    if (needsTouch(found.session, now)) {
      const expiresAt = await touchSession(db, found.session.id, now);
      if (expiresAt) setCookie(res, name, sessionCookie(config, token, expiresAt, now));
    }
    next();
  };
}
