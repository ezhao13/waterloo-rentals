import type { Db } from '../db/pool.js';
import type { UserRow } from '../db/types.js';
import { hashToken, randomToken, TOKEN_PATTERN } from './tokens.js';

/**
 * Server-side sessions. The browser holds a random token in an HttpOnly cookie;
 * the database holds only its SHA-256, the user and the expiry. Every request
 * looks the session up, so revoking (sign-out) and role changes apply at once.
 */
export const SESSION_POLICY = {
  /** A session nobody uses for this long expires (sliding). */
  ttlMs: 30 * 24 * 60 * 60_000,
  /** The expiry slides at most this often, so most requests don't write. */
  touchIntervalMs: 60 * 60_000,
  /** Signing in again keeps only this many of a user's most recently used sessions. */
  maxPerUser: 10,
} as const;

export interface Session {
  /** SHA-256 of the cookie token. */
  id: string;
  userId: string;
  expiresAt: Date;
  lastSeenAt: Date;
}

/** The session id for a cookie token, or null when the token is malformed. */
export function sessionIdFor(token: string): string | null {
  return TOKEN_PATTERN.test(token) ? hashToken(token) : null;
}

export async function createSession(
  db: Db,
  userId: string,
  now: Date,
): Promise<{ token: string; session: Session }> {
  const token = randomToken();
  const id = hashToken(token);
  const expiresAt = new Date(now.getTime() + SESSION_POLICY.ttlMs);
  await db
    .insertInto('sessions')
    .values({ id, user_id: userId, expires_at: expiresAt, created_at: now, last_seen_at: now })
    .execute();

  // Housekeeping for this user only (indexed by user_id): drop expired sessions and
  // the least recently used ones beyond the cap.
  await db
    .deleteFrom('sessions')
    .where('user_id', '=', userId)
    .where('id', '!=', id)
    .where((eb) =>
      eb.or([
        eb('expires_at', '<=', now),
        eb(
          'id',
          'not in',
          eb
            .selectFrom('sessions')
            .select('id')
            .where('user_id', '=', userId)
            .where('id', '!=', id)
            .orderBy('last_seen_at', 'desc')
            .limit(SESSION_POLICY.maxPerUser - 1),
        ),
      ]),
    )
    .execute();

  return { token, session: { id, userId, expiresAt, lastSeenAt: now } };
}

/** The user behind a cookie token, or null if it is malformed, unknown or expired. */
export async function findSession(
  db: Db,
  token: string,
  now: Date,
): Promise<{ user: UserRow; session: Session } | null> {
  const id = sessionIdFor(token);
  if (!id) return null;
  const row = await db
    .selectFrom('sessions as s')
    .innerJoin('users as u', 'u.id', 's.user_id')
    .selectAll('u')
    .select(['s.expires_at as session_expires_at', 's.last_seen_at as session_last_seen_at'])
    .where('s.id', '=', id)
    .where('s.expires_at', '>', now)
    .executeTakeFirst();
  if (!row) return null;
  const { session_expires_at, session_last_seen_at, ...user } = row;
  return {
    user,
    session: {
      id,
      userId: user.id,
      expiresAt: session_expires_at,
      lastSeenAt: session_last_seen_at,
    },
  };
}

export function needsTouch(session: Session, now: Date): boolean {
  return now.getTime() - session.lastSeenAt.getTime() >= SESSION_POLICY.touchIntervalMs;
}

/** Slides the expiry forward. Returns the new expiry, or null if the session is gone. */
export async function touchSession(db: Db, sessionId: string, now: Date): Promise<Date | null> {
  const row = await db
    .updateTable('sessions')
    .set({ expires_at: new Date(now.getTime() + SESSION_POLICY.ttlMs), last_seen_at: now })
    .where('id', '=', sessionId)
    .where('expires_at', '>', now)
    .returning('expires_at')
    .executeTakeFirst();
  return row?.expires_at ?? null;
}

export async function revokeSession(db: Db, sessionId: string): Promise<void> {
  await db.deleteFrom('sessions').where('id', '=', sessionId).execute();
}
