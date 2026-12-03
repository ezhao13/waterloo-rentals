/**
 * Where to send someone after they sign in. Only paths on this site are allowed, so
 * a crafted link such as `/sign-in?returnTo=https://evil.example` cannot turn
 * sign-in into an open redirect. The server applies it to the OAuth `returnTo`
 * and the web app applies it again before navigating.
 */

export const RETURN_TO_MAX_LENGTH = 512;
export const DEFAULT_RETURN_TO = '/';

// Parsed against a placeholder origin: anything that resolves elsewhere is rejected.
const PLACEHOLDER_ORIGIN = 'https://return-to.invalid';

// The API and the sign-in steps themselves are never destinations (they would loop).
const BLOCKED_PATH = /^\/(?:api|sign-in|welcome)(?:\/|$)/;

// Backslashes and control characters are rewritten or dropped by URL parsers in
// ways that differ between browsers ("/\evil.example", "/\t/evil.example").
// Nothing legitimate needs them.
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARACTERS = /[\\\u0000-\u001f\u007f]/;

function isPlainPath(value: string): boolean {
  return (
    value.length > 0 &&
    value.length <= RETURN_TO_MAX_LENGTH &&
    // A path has exactly one leading slash; "//host" is protocol-relative.
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !UNSAFE_CHARACTERS.test(value)
  );
}

export function safeReturnTo(value: unknown, fallback: string = DEFAULT_RETURN_TO): string {
  if (typeof value !== 'string' || !isPlainPath(value)) return fallback;
  let url: URL;
  try {
    url = new URL(value, PLACEHOLDER_ORIGIN);
  } catch {
    return fallback;
  }
  if (url.origin !== PLACEHOLDER_ORIGIN) return fallback;
  // The normalised form is what gets checked and returned, and it has to pass the same
  // checks again: "/a/../api" counts as "/api", "/.//evil.example" normalises to the
  // protocol-relative "//evil.example", and percent-encoding can push it over the limit.
  const path = `${url.pathname}${url.search}${url.hash}`;
  if (!isPlainPath(path) || BLOCKED_PATH.test(url.pathname)) return fallback;
  return path;
}
