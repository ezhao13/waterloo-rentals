import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { isDeadlock, isExclusionViolation, isUniqueViolation } from '../../src/db/errors.js';
import type { ListingRow, UserRow } from '../../src/db/types.js';
import { insertBooking, insertListing, insertUser } from '../helpers/factories.js';
import { createTestDatabase, type TestDatabase } from '../helpers/test-db.js';

let t: TestDatabase;
let landlord: UserRow;

beforeAll(async () => {
  t = await createTestDatabase();
  landlord = await insertUser(t.db, { role: 'LANDLORD' });
});
afterAll(async () => {
  await t.close();
});

async function freshListing(overrides: Partial<ListingRow> = {}) {
  return insertListing(t.db, landlord.id, overrides);
}

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected the statement to be rejected');
}

describe('bookings_no_overlap (the double-booking guard)', () => {
  it('rejects a second active booking for the same dates', async () => {
    const listing = await freshListing();
    const [a, b] = [await insertUser(t.db), await insertUser(t.db)];
    await insertBooking(t.db, listing, a.id);
    const error = await rejectionOf(insertBooking(t.db, listing, b.id));
    expect(isExclusionViolation(error, 'bookings_no_overlap')).toBe(true);
  });

  it('allows back-to-back terms because move_out is exclusive', async () => {
    const listing = await freshListing();
    const [a, b] = [await insertUser(t.db), await insertUser(t.db)];
    await insertBooking(t.db, listing, a.id, { move_in: '2027-01-01', move_out: '2027-05-01' });
    await expect(
      insertBooking(t.db, listing, b.id, { move_in: '2027-05-01', move_out: '2027-09-01' }),
    ).resolves.toBeDefined();
  });

  it('ignores expired and cancelled bookings, but not when one is re-activated', async () => {
    const listing = await freshListing();
    const [a, b, c] = [await insertUser(t.db), await insertUser(t.db), await insertUser(t.db)];
    const expired = await insertBooking(t.db, listing, a.id, { status: 'EXPIRED' });
    await insertBooking(t.db, listing, b.id, { status: 'CANCELLED' });
    await insertBooking(t.db, listing, c.id, { status: 'CONFIRMED', confirmed_at: new Date() });

    const error = await rejectionOf(
      t.db
        .updateTable('bookings')
        .set({ status: 'CONFIRMED', confirmed_at: new Date() })
        .where('id', '=', expired.id)
        .execute(),
    );
    expect(isExclusionViolation(error, 'bookings_no_overlap')).toBe(true);
  });

  it('keeps at most one active booking under unserialized concurrent inserts', async () => {
    // Without a lock, two inserters can each wait on the other's uncommitted row;
    // Postgres then aborts one side (40P01). Either way that row is not written.
    const listing = await freshListing();
    const tenants = await Promise.all(Array.from({ length: 6 }, () => insertUser(t.db)));
    const results = await Promise.allSettled(
      tenants.map((tenant) => insertBooking(t.db, listing, tenant.id)),
    );
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of rejected) {
      expect(isExclusionViolation(r.reason) || isDeadlock(r.reason)).toBe(true);
    }
  });

  it('turns concurrent checkouts into clean conflicts when the listing row is locked first', async () => {
    // The pattern startCheckout uses: lock the listing, then insert. Waiters
    // queue on the row lock and see the winner's committed hold.
    const listing = await freshListing();
    const tenants = await Promise.all(Array.from({ length: 12 }, () => insertUser(t.db)));
    const started = Date.now();
    const results = await Promise.allSettled(
      tenants.map((tenant) =>
        t.db.transaction().execute(async (trx) => {
          await trx
            .selectFrom('listings')
            .select('id')
            .where('id', '=', listing.id)
            .forUpdate()
            .executeTakeFirstOrThrow();
          return insertBooking(trx, listing, tenant.id);
        }),
      ),
    );
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(rejected).toHaveLength(11);
    for (const r of rejected)
      expect(isExclusionViolation(r.reason, 'bookings_no_overlap')).toBe(true);
    expect(Date.now() - started).toBeLessThan(900); // no deadlock-detector delays
  });
});

describe('bookings_one_pending_per_tenant', () => {
  it('allows only one checkout in progress per tenant', async () => {
    const [first, second] = [await freshListing(), await freshListing()];
    const tenant = await insertUser(t.db);
    await insertBooking(t.db, first, tenant.id);
    const error = await rejectionOf(insertBooking(t.db, second, tenant.id));
    expect(isUniqueViolation(error, 'bookings_one_pending_per_tenant')).toBe(true);
  });
});

describe('listing constraints', () => {
  it.each([
    ['a deposit above one month of rent', { rent_cents: 90_000, deposit_cents: 95_000 }],
    ['a private room in a studio', { listing_type: 'PRIVATE_ROOM' as const, bedrooms: 0 }],
    ['a quarter bathroom', { bathrooms: 1.25 }],
    ['a location outside Waterloo Region', { lat: 43.65, lng: -79.38 }],
    ['an unsupported lease length', { lease_months: 6 as 4 }],
  ])('rejects %s', async (_label, overrides) => {
    await expect(freshListing(overrides)).rejects.toMatchObject({ code: '23514' });
  });

  it('maintains the keyword search vector automatically', async () => {
    const listing = await freshListing({ title: 'Quiet basement suite near Laurier' });
    const { rows } = await t.pool.query(
      `SELECT id FROM listings
        WHERE id = $1 AND search_tsv @@ to_tsquery('english', 'basements & laurier')`,
      [listing.id],
    );
    expect(rows).toHaveLength(1);
  });
});
