import { ApiError } from './graphql';

/** A sentence a person can act on, for any error a query or mutation can throw. */
export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'RATE_LIMITED' && error.retryAfterSeconds) {
      const wait = error.retryAfterSeconds;
      return `Too many requests in a short time. Try again in ${wait} second${wait === 1 ? '' : 's'}.`;
    }
    return error.message;
  }
  return 'Something went wrong on our side. Try again in a moment.';
}

/** `pageTitle('About this demo')` → "About this demo · Waterloo Rentals (demo)". */
export function pageTitle(page?: string): string {
  return page ? `${page} · Waterloo Rentals (demo)` : 'Waterloo Rentals (demo)';
}
