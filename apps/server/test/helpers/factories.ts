import { randomBytes } from 'node:crypto';

import { addMonths } from '@wr/shared';

import type { Db } from '../../src/db/pool.js';
import type {
  BookingRow,
  ListingRow,
  NewBooking,
  NewListing,
  UserRow,
} from '../../src/db/types.js';

const suffix = () => randomBytes(4).toString('hex');

export async function insertUser(
  db: Db,
  overrides: Partial<Pick<UserRow, 'role' | 'name' | 'email' | 'google_sub' | 'is_demo'>> = {},
): Promise<UserRow> {
  const id = suffix();
  return db
    .insertInto('users')
    .values({
      email: `user-${id}@example.test`,
      name: `Test User ${id}`,
      role: 'TENANT',
      google_sub: `google-${id}`,
      ...overrides,
    })
    .returningAll()
    .executeTakeFirstOrThrow();
}

/** A published listing unless `overrides.status` says otherwise. */
export async function insertListing(
  db: Db,
  landlordId: string,
  overrides: Partial<NewListing> = {},
): Promise<ListingRow> {
  const status = overrides.status ?? 'PUBLISHED';
  return db
    .insertInto('listings')
    .values({
      landlord_id: landlordId,
      title: 'Bright two-bedroom near campus',
      description:
        'A bright two-bedroom apartment a short walk from the University of Waterloo, with in-building laundry.',
      listing_type: 'ENTIRE_PLACE',
      property_kind: 'APARTMENT',
      bedrooms: 2,
      bathrooms: 1,
      rent_cents: 180_000,
      deposit_cents: 90_000,
      available_from: '2027-01-01',
      lease_months: 4,
      laundry: 'IN_BUILDING',
      neighbourhood: 'northdale',
      street: 'Lester St near Columbia St W',
      lat: 43.4757,
      lng: -80.5333,
      status,
      // A published listing must say when (listings_published_has_date).
      published_at: status === 'PUBLISHED' ? new Date() : null,
      ...overrides,
    })
    .returningAll()
    .executeTakeFirstOrThrow();
}

export async function insertBooking(
  db: Db,
  listing: Pick<ListingRow, 'id' | 'available_from' | 'lease_months' | 'deposit_cents'>,
  tenantId: string,
  overrides: Partial<NewBooking> = {},
): Promise<BookingRow> {
  return db
    .insertInto('bookings')
    .values({
      listing_id: listing.id,
      tenant_id: tenantId,
      move_in: listing.available_from,
      move_out: addMonths(listing.available_from, listing.lease_months),
      deposit_cents: listing.deposit_cents,
      hold_expires_at: new Date(Date.now() + 35 * 60_000),
      ...overrides,
    })
    .returningAll()
    .executeTakeFirstOrThrow();
}
