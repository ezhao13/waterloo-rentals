import { onTestFinished, vi } from 'vitest';

import { GRAPHQL_ENDPOINT } from '../lib/graphql';

/** What the stubbed server does with one request. */
export type StubReply =
  | { status?: number; body: unknown; headers?: Record<string, string> }
  | { reject: Error }
  | { hang: true };

type Variables = Record<string, unknown>;

/** A fixed reply, or one computed from the request's variables (or JSON body for REST routes). */
export type StubHandler = StubReply | ((variables: Variables) => StubReply);

export interface StubRequest {
  /** GraphQL operation name, or `METHOD /path` for other routes. */
  key: string;
  variables: Variables;
  headers: Headers;
}

export const reply = {
  /** 200 with `{ data }`. */
  data: (data: unknown): StubReply => ({ body: { data } }),
  /** A GraphQL error as the API sends it. */
  error: (
    code: string,
    message: string = code,
    extensions: Record<string, unknown> = {},
    status = 200,
  ): StubReply => ({
    status,
    body: { data: null, errors: [{ message, extensions: { code, ...extensions } }] },
  }),
  /** Any HTTP response, for the REST auth routes. */
  http: (status: number, body: unknown, headers?: Record<string, string>): StubReply => ({
    status,
    body,
    headers,
  }),
  /** fetch() itself fails, as it does offline. */
  offline: (): StubReply => ({ reject: new TypeError('Failed to fetch') }),
  /** Never answers (until aborted), to hold a screen in its loading state. */
  hang: (): StubReply => ({ hang: true }),
};

export const SIGNED_OUT = reply.data({ me: null });

/** An empty home page, for tests that only pass through it (e.g. after signing out). */
export const EMPTY_HOME_PAGE: Record<string, StubReply> = {
  HomeNeighbourhoods: reply.data({ neighbourhoods: [] }),
  HomeListings: reply.data({
    listings: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } },
  }),
};

const OPERATION_NAME = /\b(?:query|mutation|subscription)\s+(\w+)/;

function requestUrl(input: Parameters<typeof fetch>[0]): URL {
  const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  return new URL(href, 'http://localhost');
}

/**
 * Stubs `fetch` with a fake API that answers each GraphQL operation by name (and REST
 * routes by `METHOD /path`). `Viewer` defaults to signed out. A request with no handler
 * fails the test, so a screen can't silently depend on a request the test didn't expect.
 */
export function stubApi(handlers: Record<string, StubHandler> = {}) {
  const table = new Map<string, StubHandler>(Object.entries({ Viewer: SIGNED_OUT, ...handlers }));
  const requests: StubRequest[] = [];
  const unhandled = new Set<string>();

  const fetchMock = vi.fn<typeof fetch>((input, init) => {
    const url = requestUrl(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    let key = `${method} ${url.pathname}`;
    let variables: Variables = (body ?? {}) as Variables;
    if (url.pathname === GRAPHQL_ENDPOINT) {
      const operation = body as { query?: string; variables?: Variables } | undefined;
      key = OPERATION_NAME.exec(operation?.query ?? '')?.[1] ?? '(anonymous operation)';
      variables = operation?.variables ?? {};
    }
    requests.push({ key, variables, headers: new Headers(init?.headers) });

    const handler = table.get(key);
    if (!handler) {
      unhandled.add(key);
      return Promise.resolve(new Response('stubApi: no handler', { status: 500 }));
    }
    const result = typeof handler === 'function' ? handler(variables) : handler;
    if ('reject' in result) return Promise.reject(result.reject);
    if ('hang' in result) {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error));
      });
    }
    return Promise.resolve(
      new Response(JSON.stringify(result.body), {
        status: result.status ?? 200,
        headers: { 'Content-Type': 'application/json', ...result.headers },
      }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);

  onTestFinished(() => {
    if (unhandled.size > 0) {
      throw new Error(`stubApi: no handler for ${[...unhandled].join(', ')}`);
    }
  });

  return {
    fetch: fetchMock,
    requests,
    /** Replaces (or adds) the handler for one operation or route. */
    set(key: string, handler: StubHandler) {
      table.set(key, handler);
    },
    /** The variables of every request made to one operation or route, in order. */
    calls(key: string): Variables[] {
      return requests.filter((request) => request.key === key).map((r) => r.variables);
    },
  };
}
