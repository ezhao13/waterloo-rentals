import { describe, expect, it, vi } from 'vitest';

import { TypedDocumentString } from '../gql/graphql';
import { stubFetch } from '../test/fetch';
import { ApiError, CSRF_HEADER, execute, GRAPHQL_ENDPOINT } from './graphql';

const Ping = new TypedDocumentString<{ ping: string }, { id: string }>(
  'query Ping($id: ID!) { ping(id: $id) }',
);

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  const error: unknown = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(error instanceof ApiError)) throw new Error(`expected an ApiError, got ${String(error)}`);
  return error;
}

describe('execute', () => {
  it('posts the operation with the CSRF header and the session cookie', async () => {
    const fetchMock = stubFetch({ body: { data: { ping: 'pong' } } });

    await expect(execute(Ping, { id: '1' })).resolves.toEqual({ ping: 'pong' });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(GRAPHQL_ENDPOINT);
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin' });
    expect(new Headers(init?.headers).get(CSRF_HEADER)).toBe('1');
    expect(JSON.parse(init?.body as string)).toEqual({
      query: 'query Ping($id: ID!) { ping(id: $id) }',
      variables: { id: '1' },
    });
  });

  it('turns GraphQL errors into ApiErrors with their code, field errors and retry hint', async () => {
    stubFetch({
      body: {
        data: null,
        errors: [
          {
            message: 'Check the highlighted fields.',
            extensions: { code: 'BAD_USER_INPUT', fieldErrors: { title: ['Too short'] } },
          },
        ],
      },
    });
    const invalid = await failure(execute(Ping, { id: '1' }));
    expect(invalid).toMatchObject({
      code: 'BAD_USER_INPUT',
      message: 'Check the highlighted fields.',
      fieldErrors: { title: ['Too short'] },
      transient: false,
    });

    stubFetch({
      status: 429,
      body: {
        errors: [
          { message: 'Slow down', extensions: { code: 'RATE_LIMITED', retryAfterSeconds: 12 } },
        ],
      },
    });
    expect(await failure(execute(Ping, { id: '1' }))).toMatchObject({
      code: 'RATE_LIMITED',
      retryAfterSeconds: 12,
    });
  });

  it('never shows the text of unexpected server errors', async () => {
    stubFetch({
      body: {
        errors: [{ message: 'relation "listings" does not exist', extensions: { code: 'X' } }],
      },
    });
    const error = await failure(execute(Ping, { id: '1' }));
    expect(error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(error.message).not.toContain('relation');
    expect(error.transient).toBe(true);
  });

  it('reports a failed connection as a retryable network error', async () => {
    stubFetch({ reject: new TypeError('Failed to fetch') });
    const error = await failure(execute(Ping, { id: '1' }));
    expect(error).toMatchObject({ code: 'NETWORK', transient: true });
  });

  it('treats a non-JSON error page as a server error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() =>
        Promise.resolve(new Response('<html>Bad gateway</html>', { status: 502 })),
      ),
    );
    expect((await failure(execute(Ping, { id: '1' }))).code).toBe('INTERNAL_SERVER_ERROR');
  });

  it('lets an aborted request reject as an AbortError', async () => {
    const controller = new AbortController();
    controller.abort();
    stubFetch({ reject: controller.signal.reason as DOMException });
    await expect(execute(Ping, { id: '1' }, { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});
