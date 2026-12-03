import { parseSetCookie, type SetCookie } from 'cookie';

/** The Set-Cookie headers of a supertest response, parsed, by cookie name. */
export function setCookies(res: { headers: Record<string, unknown> }): Map<string, SetCookie> {
  const raw = res.headers['set-cookie'];
  const list = Array.isArray(raw) ? (raw as string[]) : typeof raw === 'string' ? [raw] : [];
  return new Map(list.map((header) => [parseSetCookie(header).name, parseSetCookie(header)]));
}

/** "name=value" for the Cookie request header, from a response that set it. */
export function cookieHeader(res: { headers: Record<string, unknown> }, name: string): string {
  const cookie = setCookies(res).get(name);
  if (!cookie?.value) throw new Error(`response did not set ${name}`);
  return `${name}=${cookie.value}`;
}
