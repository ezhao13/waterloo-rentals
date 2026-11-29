import type { TypedDocumentString } from '../gql/graphql';

/** Must match the server's CSRF header (apps/server/src/graphql/yoga.ts). */
export const CSRF_HEADER = 'x-wr-csrf';
export const GRAPHQL_ENDPOINT = '/api/graphql';

export type ApiErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'BAD_USER_INPUT'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_SERVER_ERROR'
  | 'NETWORK';

interface WireError {
  message: string;
  extensions?: {
    code?: string;
    fieldErrors?: Record<string, string[]>;
    retryAfterSeconds?: number;
  };
}

/** Every failure the UI handles: GraphQL errors, HTTP errors and network failures. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: ApiErrorCode,
    readonly fieldErrors: Record<string, string[]> = {},
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Worth retrying automatically (the request itself was fine). */
  get transient(): boolean {
    return (
      this.code === 'NETWORK' ||
      this.code === 'INTERNAL_SERVER_ERROR' ||
      this.code === 'SERVICE_UNAVAILABLE'
    );
  }
}

const KNOWN_CODES = new Set<string>([
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'BAD_USER_INPUT',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'SERVICE_UNAVAILABLE',
]);

const GENERIC_FAILURE = 'Something went wrong on our side. Try again in a moment.';

function toApiError(error: WireError): ApiError {
  const code = error.extensions?.code;
  if (code && KNOWN_CODES.has(code)) {
    return new ApiError(
      error.message,
      code as ApiErrorCode,
      error.extensions?.fieldErrors ?? {},
      error.extensions?.retryAfterSeconds ?? null,
    );
  }
  return new ApiError(GENERIC_FAILURE, 'INTERNAL_SERVER_ERROR');
}

/** Runs a typed operation against the API (same origin, session cookie, CSRF header). */
export async function execute<TResult, TVariables>(
  document: TypedDocumentString<TResult, TVariables>,
  variables?: TVariables,
  options: { signal?: AbortSignal } = {},
): Promise<TResult> {
  let response: Response;
  try {
    response = await fetch(GRAPHQL_ENDPOINT, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/graphql-response+json, application/json',
        [CSRF_HEADER]: '1',
      },
      body: JSON.stringify({ query: document.toString(), variables }),
      signal: options.signal,
    });
  } catch (error) {
    // A cancelled request (unmount, a newer search) is not a failure to show anyone.
    if (options.signal?.aborted) throw error;
    throw new ApiError(
      "Couldn't reach the server. Check your connection and try again.",
      'NETWORK',
    );
  }

  let body: { data?: TResult | null; errors?: WireError[] } | undefined;
  try {
    body = (await response.json()) as typeof body;
  } catch (error) {
    if (options.signal?.aborted) throw error;
    body = undefined; // An HTML error page from a proxy, or an empty body.
  }
  const firstError = body?.errors?.[0];
  if (firstError) throw toApiError(firstError);
  if (!response.ok || body?.data == null) {
    throw new ApiError(GENERIC_FAILURE, 'INTERNAL_SERVER_ERROR');
  }
  return body.data;
}
