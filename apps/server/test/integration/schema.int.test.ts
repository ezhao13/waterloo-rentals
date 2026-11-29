import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadMigrations, runMigrations } from '../../src/db/migrate.js';
import type { BookingRow, Database, ListingRow, SessionRow, UserRow } from '../../src/db/types.js';
import { createTestDatabase, type TestDatabase } from '../helpers/test-db.js';

/**
 * `satisfies Record<keyof Row, true>` makes the type checker fail if a column is
 * added to or removed from db/types.ts without updating this list; the test then
 * fails if the list and the real table disagree. Together: types.ts ⇔ migrations.
 */
const COLUMNS: { [T in keyof Database]?: Record<string, true> } = {
  users: {
    id: true,
    google_sub: true,
    email: true,
    name: true,
    avatar_url: true,
    role: true,
    is_demo: true,
    created_at: true,
    updated_at: true,
  } satisfies Record<keyof UserRow, true>,
  sessions: {
    id: true,
    user_id: true,
    expires_at: true,
    created_at: true,
    last_seen_at: true,
  } satisfies Record<keyof SessionRow, true>,
  listings: {
    id: true,
    landlord_id: true,
    title: true,
    description: true,
    listing_type: true,
    property_kind: true,
    bedrooms: true,
    bathrooms: true,
    rent_cents: true,
    deposit_cents: true,
    available_from: true,
    lease_months: true,
    furnished: true,
    pets_allowed: true,
    utilities_included: true,
    parking: true,
    laundry: true,
    neighbourhood: true,
    street: true,
    lat: true,
    lng: true,
    status: true,
    embedding: true,
    embedding_model: true,
    embedding_hash: true,
    search_tsv: true,
    published_at: true,
    created_at: true,
    updated_at: true,
  } satisfies Record<keyof ListingRow, true>,
  bookings: {
    id: true,
    listing_id: true,
    tenant_id: true,
    move_in: true,
    move_out: true,
    status: true,
    deposit_cents: true,
    currency: true,
    hold_expires_at: true,
    stripe_checkout_session_id: true,
    stripe_checkout_url: true,
    stripe_payment_intent_id: true,
    confirmed_at: true,
    cancelled_at: true,
    refunded_at: true,
    created_at: true,
    updated_at: true,
  } satisfies Record<keyof BookingRow, true>,
};

let t: TestDatabase;
beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(async () => {
  await t.close();
});

describe('database schema', () => {
  it.each(Object.entries(COLUMNS))('%s columns match db/types.ts', async (table, columns) => {
    const { rows } = await t.pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1`,
      [table],
    );
    expect(rows.map((r) => r.column_name).sort()).toEqual(Object.keys(columns ?? {}).sort());
  });

  it('parses date, numeric and timestamptz columns the way the app expects', async () => {
    const { rows } = await t.pool.query<{ d: unknown; n: unknown; ts: unknown; c: unknown }>(
      `SELECT '2027-01-01'::date AS d, 1.5::numeric AS n, now() AS ts, count(*) AS c FROM users`,
    );
    expect(rows[0]).toMatchObject({ d: '2027-01-01', n: 1.5, c: 0 });
    expect(rows[0]?.ts).toBeInstanceOf(Date);
  });

  it('is idempotent: re-running migrations applies nothing', async () => {
    const result = await runMigrations(t.url);
    expect(result.applied).toEqual([]);
    expect(result.alreadyApplied).toEqual((await loadMigrations()).map((m) => m.version));
  });
});
