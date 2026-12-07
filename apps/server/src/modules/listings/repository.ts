import type { ListingStatus, SearchFilters } from '@wr/shared';
import { sql, type RawBuilder, type SqlBool } from 'kysely';

import type { Db } from '../../db/pool.js';
import type { ListingUpdate, NewListing } from '../../db/types.js';
import type { Cursor, ListingOrder } from './cursor.js';
import { distanceKmSql, hardFiltersSql, keywordMatchSql } from './filters.js';
import type { Availability, ListingParent } from './types.js';

/**
 * Listing reads and writes. Every read returns `ListingParent`: the listing's
 * own columns (not the embedding), its landlord's public fields, and its
 * availability, all from one query, so resolving a page never fans out.
 */

/** The listing's lease term as a range: [available_from, available_from + lease_months). */
const TERM = sql`daterange(
  l.available_from,
  (l.available_from + make_interval(months => l.lease_months))::date,
  '[)'
)`;

/**
 * Derived, never stored (SPEC Â§5): a confirmed booking that overlaps the term
 * reserves it; an unexpired pending one holds it. `now` is bound so tests can
 * move the clock.
 */
function availabilitySql(now: Date): RawBuilder<Availability> {
  const overlapping = (condition: RawBuilder<unknown>) => sql`exists (
    select 1 from bookings b
    where b.listing_id = l.id
      and daterange(b.move_in, b.move_out, '[)') && ${TERM}
      and ${condition}
  )`;
  return sql<Availability>`case
    when ${overlapping(sql`b.status = 'CONFIRMED'`)} then 'RESERVED'
    when ${overlapping(sql`b.status = 'PENDING_PAYMENT' and b.hold_expires_at > ${now}`)}
      then 'ON_HOLD'
    else 'AVAILABLE'
  end`;
}

export function selectListings(db: Db, now: Date) {
  return db
    .selectFrom('listings as l')
    .innerJoin('users as u', 'u.id', 'l.landlord_id')
    .select([
      'l.id',
      'l.landlord_id',
      'l.title',
      'l.description',
      'l.listing_type',
      'l.property_kind',
      'l.bedrooms',
      'l.bathrooms',
      'l.rent_cents',
      'l.deposit_cents',
      'l.available_from',
      'l.lease_months',
      'l.furnished',
      'l.pets_allowed',
      'l.utilities_included',
      'l.parking',
      'l.laundry',
      'l.neighbourhood',
      'l.street',
      'l.lat',
      'l.lng',
      'l.status',
      'l.published_at',
      'l.created_at',
      'l.updated_at',
      'u.name as landlord_name',
      'u.avatar_url as landlord_avatar_url',
      availabilitySql(now).as('availability'),
    ]);
}

type SelectedListing = Awaited<
  ReturnType<ReturnType<typeof selectListings>['executeTakeFirstOrThrow']>
>;

// Typed as ListingParent, so a column missing from the select list fails to compile.
export function toParent({
  landlord_name,
  landlord_avatar_url,
  ...listing
}: SelectedListing): ListingParent {
  return {
    ...listing,
    landlord: { id: listing.landlord_id, name: landlord_name, avatar_url: landlord_avatar_url },
  };
}

/** Any listing by id, whatever its status. Callers decide who may see it. */
export async function findListing(db: Db, id: string, now: Date): Promise<ListingParent | null> {
  const row = await selectListings(db, now).where('l.id', '=', id).executeTakeFirst();
  return row ? toParent(row) : null;
}

/** A landlord's own listings, any status, newest first. */
export async function listListingsByLandlord(
  db: Db,
  landlordId: string,
  now: Date,
): Promise<ListingParent[]> {
  const rows = await selectListings(db, now)
    .where('l.landlord_id', '=', landlordId)
    .orderBy('l.created_at', 'desc')
    .orderBy('l.id', 'desc')
    .execute();
  return rows.map(toParent);
}

interface SortSpec {
  /** What the rows are sorted by; ties are broken by id in the same direction. */
  by: RawBuilder<unknown>;
  direction: 'asc' | 'desc';
  /** The value a cursor records for a row. */
  key: RawBuilder<string | number>;
}

function sortSpec(order: ListingOrder, filters: SearchFilters): SortSpec {
  switch (order) {
    case 'NEWEST':
      return {
        by: sql`l.published_at`,
        direction: 'desc',
        // Every microsecond, in UTC, so it compares back exactly.
        key: sql<string>`to_char(l.published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
      };
    case 'PRICE_ASC':
    case 'PRICE_DESC':
      return {
        by: sql`l.rent_cents`,
        direction: order === 'PRICE_ASC' ? 'asc' : 'desc',
        key: sql<number>`l.rent_cents`,
      };
    case 'DISTANCE': {
      if (filters.near === null) throw new Error('DISTANCE order needs a landmark');
      // float8 prints and parses back exactly, and the expression is deterministic.
      const km = distanceKmSql(filters.near);
      return { by: km, direction: 'asc', key: km };
    }
  }
}

/** Rows strictly after the cursor's row, in the cursor's order. */
function afterCursor(cursor: Cursor): RawBuilder<SqlBool> {
  switch (cursor.s) {
    case 'NEWEST':
      return sql`(l.published_at, l.id) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)`;
    case 'PRICE_ASC':
      return sql`(l.rent_cents, l.id) > (${cursor.rent}::int, ${cursor.id}::uuid)`;
    case 'PRICE_DESC':
      return sql`(l.rent_cents, l.id) < (${cursor.rent}::int, ${cursor.id}::uuid)`;
    case 'DISTANCE':
      return sql`(${distanceKmSql(cursor.near)}, l.id) > (${cursor.km}::float8, ${cursor.id}::uuid)`;
  }
}

export interface PublishedPage {
  filters: SearchFilters;
  order: ListingOrder;
  cursor: Cursor | null;
  limit: number;
  now: Date;
}

/**
 * Published listings matching the filters, one page in the given order. The
 * cursor must have been decoded for the same order (decodeCursor checks).
 */
export async function listPublishedListings(
  db: Db,
  { filters, order, cursor, limit, now }: PublishedPage,
): Promise<{ listing: ListingParent; key: string | number }[]> {
  const { by, direction, key } = sortSpec(order, filters);
  let query = selectListings(db, now)
    .select(key.as('sort_key'))
    .where('l.status', '=', 'PUBLISHED');

  const hard = hardFiltersSql(filters);
  if (hard) query = query.where(hard);
  if (filters.semanticQuery !== null) query = query.where(keywordMatchSql(filters.semanticQuery));
  if (cursor) query = query.where(afterCursor(cursor));

  const rows = await query.orderBy(by, direction).orderBy('l.id', direction).limit(limit).execute();
  return rows.map(({ sort_key, ...row }) => ({ listing: toParent(row), key: sort_key }));
}

export async function insertListing(db: Db, values: NewListing): Promise<void> {
  await db.insertInto('listings').values(values).execute();
}

/** Updates the listing only if `landlordId` owns it. False when nothing matched. */
export async function updateOwnedListing(
  db: Db,
  id: string,
  landlordId: string,
  values: ListingUpdate,
): Promise<boolean> {
  const result = await db
    .updateTable('listings')
    .set(values)
    .where('id', '=', id)
    .where('landlord_id', '=', landlordId)
    .executeTakeFirst();
  return result.numUpdatedRows > 0n;
}

/**
 * Sets the status if `landlordId` owns the listing. Entering PUBLISHED stamps
 * `published_at` (so a relisted listing sorts as new); publishing again is a no-op.
 */
export async function setOwnedListingStatus(
  db: Db,
  id: string,
  landlordId: string,
  status: ListingStatus,
  now: Date,
): Promise<boolean> {
  const result = await db
    .updateTable('listings')
    .set(
      status === 'PUBLISHED'
        ? {
            status,
            published_at: sql<Date>`case when status = 'PUBLISHED' then published_at else ${now} end`,
          }
        : { status },
    )
    .where('id', '=', id)
    .where('landlord_id', '=', landlordId)
    .executeTakeFirst();
  return result.numUpdatedRows > 0n;
}
