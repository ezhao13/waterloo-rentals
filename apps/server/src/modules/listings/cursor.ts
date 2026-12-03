import { isIsoDate, LANDMARK_IDS, type SearchFilters } from '@wr/shared';
import { z } from 'zod';

/**
 * Keyset cursors for `listings`. A cursor carries the last row's exact sort key
 * and id, so the next page starts strictly after it even when rows are added in
 * between. It is opaque to clients but not secret: every field is validated
 * here before it reaches SQL (as a bound parameter), so a hand-made cursor can
 * at worst point somewhere else in the same public list.
 */

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `YYYY-MM-DDTHH:MM:SS.ffffffZ`, as the repository prints `published_at` (microseconds, UTC). */
const MICROSECOND_INSTANT = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d\.\d{6}Z$/;

const id = z.string().regex(UUID);

const CursorSchema = z.discriminatedUnion('s', [
  z.strictObject({
    s: z.literal('NEWEST'),
    at: z
      .string()
      .regex(MICROSECOND_INSTANT)
      .refine((value) => isIsoDate(value.slice(0, 10))),
    id,
  }),
  z.strictObject({
    s: z.enum(['PRICE_ASC', 'PRICE_DESC']),
    rent: z.int().min(0).max(2_147_483_647),
    id,
  }),
  z.strictObject({
    s: z.literal('DISTANCE'),
    near: z.enum(LANDMARK_IDS),
    km: z.number().min(0).max(20_100),
    id,
  }),
]);

export type Cursor = z.infer<typeof CursorSchema>;
export type ListingOrder = Cursor['s'];

/** The order `listings` uses for these (normalized) filters. */
export function listingOrder(filters: SearchFilters): ListingOrder {
  switch (filters.sort) {
    case 'PRICE_ASC':
    case 'PRICE_DESC':
      return filters.sort;
    case 'DISTANCE':
      // normalizeFilters drops DISTANCE when there is no landmark.
      return filters.near === null ? 'NEWEST' : 'DISTANCE';
    case 'NEWEST':
    case 'RELEVANCE': // only means something in `search`; plain lists are newest first
    case null:
      return 'NEWEST';
  }
}

/** The cursor for a row, from the sort key the repository selected for it. */
export function cursorAt(
  order: ListingOrder,
  filters: SearchFilters,
  key: string | number,
  id: string,
): Cursor {
  switch (order) {
    case 'NEWEST':
      return { s: order, at: String(key), id };
    case 'PRICE_ASC':
    case 'PRICE_DESC':
      return { s: order, rent: Number(key), id };
    case 'DISTANCE':
      if (filters.near === null) throw new Error('DISTANCE order needs a landmark');
      return { s: order, near: filters.near, km: Number(key), id };
  }
}

export function encodeCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

/**
 * The cursor if it is well formed and was made for the same order (and, for
 * DISTANCE, the same landmark); otherwise null.
 */
export function decodeCursor(value: string, filters: SearchFilters): Cursor | null {
  if (value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  const parsed = CursorSchema.safeParse(json);
  if (!parsed.success) return null;
  const cursor = parsed.data;
  if (cursor.s !== listingOrder(filters)) return null;
  if (cursor.s === 'DISTANCE' && cursor.near !== filters.near) return null;
  return cursor;
}
