import { describe, expect, it } from 'vitest';

import { needsTouch, SESSION_POLICY, sessionIdFor, type Session } from './sessions.js';
import { hashToken, randomToken } from './tokens.js';

describe('sessionIdFor', () => {
  it('hashes well-formed tokens and refuses anything else', () => {
    const token = randomToken();
    expect(sessionIdFor(token)).toBe(hashToken(token));
    for (const bad of ['', 'short', `${token}x`, `${token.slice(0, 42)}!`, hashToken(token)]) {
      expect(sessionIdFor(bad)).toBeNull();
    }
  });
});

describe('needsTouch', () => {
  const lastSeenAt = new Date('2027-01-10T12:00:00Z');
  const session: Session = {
    id: hashToken(randomToken()),
    userId: 'u',
    expiresAt: new Date(lastSeenAt.getTime() + SESSION_POLICY.ttlMs),
    lastSeenAt,
  };
  const after = (ms: number) => new Date(lastSeenAt.getTime() + ms);

  it('slides at most once per touch interval', () => {
    expect(needsTouch(session, after(0))).toBe(false);
    expect(needsTouch(session, after(SESSION_POLICY.touchIntervalMs - 1))).toBe(false);
    expect(needsTouch(session, after(SESSION_POLICY.touchIntervalMs))).toBe(true);
  });
});
