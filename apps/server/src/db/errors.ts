/** Narrow helpers for the Postgres errors the application handles on purpose. */

interface PgError {
  code: string;
  constraint?: string;
}

function isPgError(error: unknown): error is PgError {
  return (
    typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
  );
}

/** 23P01: an EXCLUDE constraint rejected the row (e.g. overlapping booking). */
export function isExclusionViolation(error: unknown, constraint?: string): boolean {
  return (
    isPgError(error) &&
    error.code === '23P01' &&
    (constraint === undefined || error.constraint === constraint)
  );
}

/** 40P01: Postgres aborted this transaction to break a lock cycle. Safe to retry. */
export function isDeadlock(error: unknown): boolean {
  return isPgError(error) && error.code === '40P01';
}

/** 23505: a UNIQUE constraint or index rejected the row. */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  return (
    isPgError(error) &&
    error.code === '23505' &&
    (constraint === undefined || error.constraint === constraint)
  );
}
