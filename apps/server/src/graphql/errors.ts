import { GraphQLError } from 'graphql';
import type { z } from 'zod';

/**
 * Errors the client is meant to see. Anything else thrown in a resolver is
 * masked by Yoga as "Unexpected error." and logged with the request id.
 */
export type ErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'BAD_USER_INPUT'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE';

function clientError(code: ErrorCode, message: string, extensions: Record<string, unknown> = {}) {
  return new GraphQLError(message, { extensions: { ...extensions, code } });
}

export const unauthenticated = () => clientError('UNAUTHENTICATED', 'Sign in to continue.');

export const forbidden = (message = 'You don’t have access to this.') =>
  clientError('FORBIDDEN', message);

export const notFound = (what: string) => clientError('NOT_FOUND', `${what} not found.`);

export const conflict = (message: string, extensions?: Record<string, unknown>) =>
  clientError('CONFLICT', message, extensions);

export const serviceUnavailable = (message: string) => clientError('SERVICE_UNAVAILABLE', message);

export const rateLimited = (retryAfterMs: number) => {
  const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
  return clientError('RATE_LIMITED', `Too many requests. Try again in ${retryAfterSeconds}s.`, {
    retryAfterSeconds,
  });
};

/** Field-level messages for forms: { fieldErrors: { rentCents: ['…'] } }. */
export function badUserInput(error: z.ZodError, message = 'Some fields need attention.') {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const path = issue.path.join('.') || '_';
    (fieldErrors[path] ??= []).push(issue.message);
  }
  return clientError('BAD_USER_INPUT', message, { fieldErrors });
}

/** BAD_USER_INPUT for one argument, in the same shape as `badUserInput`. */
export const invalidField = (field: string, message: string) =>
  clientError('BAD_USER_INPUT', message, { fieldErrors: { [field]: [message] } });

/** Parses untrusted input with a Zod schema or throws BAD_USER_INPUT. */
export function parseInput<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw badUserInput(result.error);
  return result.data;
}
