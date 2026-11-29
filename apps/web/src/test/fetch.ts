import { vi } from 'vitest';

type Reply = { status?: number; body: unknown } | { reject: Error };

/**
 * Stubs `fetch` with one reply per call (the last reply repeats). Returns the mock so tests
 * can inspect requests.
 */
export function stubFetch(...replies: Reply[]) {
  let call = 0;
  const mock = vi.fn<typeof fetch>(() => {
    const reply = replies[Math.min(call++, replies.length - 1)];
    if (!reply) throw new Error('stubFetch needs at least one reply');
    if ('reject' in reply) return Promise.reject(reply.reject);
    return Promise.resolve(
      new Response(JSON.stringify(reply.body), {
        status: reply.status ?? 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}
