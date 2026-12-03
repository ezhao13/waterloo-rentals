import { createHash } from 'node:crypto';

import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DEMO_LISTINGS } from '../../src/db/seed/data.js';
import { demoListingId, seedDemoData, termStartFor } from '../../src/db/seed/seed.js';
import { findListing } from '../../src/modules/listings/repository.js';
import { backfillEmbeddings } from '../../src/modules/search/backfill.js';
import { EMBEDDING_DIMENSIONS, type Embedder } from '../../src/modules/search/embeddings.js';
import { insertBooking, insertListing, insertUser } from '../helpers/factories.js';
import { createTestDatabase, type TestDatabase } from '../helpers/test-db.js';

let t: TestDatabase;
beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(async () => {
  await t.close();
});

const NOW = new Date('2026-12-03T15:00:00Z');
const TODAY = '2026-12-03';
const RESERVED = DEMO_LISTINGS.filter((l) => l.reservedBy);

/** Deterministic vectors, so tests never call a model. */
function fakeEmbedder(model = 'fake-embedding-model'): Embedder & { calls: string[][] } {
  const calls: string[][] = [];
  return {
    model,
    calls,
    embed: (texts) => {
      calls.push(texts);
      return Promise.resolve(
        texts.map((text) => {
          const digest = createHash('sha256').update(text).digest();
          return Array.from(
            { length: EMBEDDING_DIMENSIONS },
            (_, i) => digest[i % 32]! / 255 - 0.5,
          );
        }),
      );
    },
  };
}

async function demoRows() {
  return t.db
    .selectFrom('listings')
    .select(['id', 'available_from', 'status', 'published_at', 'landlord_id'])
    .where(
      'id',
      'in',
      DEMO_LISTINGS.map((l) => demoListingId(l.key)),
    )
    .orderBy('id')
    .execute();
}

describe('seedDemoData', () => {
  it('loads every demo listing as published, with demo bookings reserving a few', async () => {
    const result = await seedDemoData(t.db, { today: TODAY, now: NOW });
    expect(result).toEqual({
      landlords: 6,
      listings: DEMO_LISTINGS.length,
      reserved: RESERVED.length,
    });

    const rows = await demoRows();
    expect(rows).toHaveLength(DEMO_LISTINGS.length);
    for (const row of rows) {
      expect(row.status).toBe('PUBLISHED');
      expect(row.published_at!.getTime()).toBeLessThan(NOW.getTime());
    }

    for (const spec of DEMO_LISTINGS) {
      const listing = await findListing(t.db, demoListingId(spec.key), NOW);
      expect({
        key: spec.key,
        from: listing?.available_from,
        availability: listing?.availability,
      }).toEqual({
        key: spec.key,
        from: termStartFor(spec.starts, TODAY),
        availability: spec.reservedBy ? 'RESERVED' : 'AVAILABLE',
      });
    }

    // Demo people can't sign in: no Google account, and an undeliverable address.
    const people = await t.db
      .selectFrom('users')
      .select(['google_sub', 'email'])
      .where('email', 'like', '%.invalid')
      .execute();
    expect(people).toHaveLength(8);
    expect(people.every((p) => p.google_sub === null)).toBe(true);
  });

  it('is safe to run again: same rows, same people, same bookings', async () => {
    const before = await demoRows();
    const result = await seedDemoData(t.db, { today: TODAY, now: NOW });
    expect(result.reserved).toBe(RESERVED.length);
    expect(await demoRows()).toEqual(before);

    const counts = await t.db
      .selectFrom('users')
      .select((eb) => eb.fn.countAll<number>().as('n'))
      .where('email', 'like', '%.invalid')
      .executeTakeFirstOrThrow();
    expect(counts.n).toBe(8);
    const bookings = await t.db
      .selectFrom('bookings')
      .select((eb) => eb.fn.countAll<number>().as('n'))
      .executeTakeFirstOrThrow();
    expect(bookings.n).toBe(RESERVED.length);
  });

  it('moves terms forward when run later, and the demo bookings with them', async () => {
    const later = { today: '2027-02-15', now: new Date('2027-02-15T15:00:00Z') };
    await seedDemoData(t.db, later);
    for (const spec of DEMO_LISTINGS) {
      const listing = await findListing(t.db, demoListingId(spec.key), later.now);
      expect({
        key: spec.key,
        from: listing?.available_from,
        availability: listing?.availability,
      }).toEqual({
        key: spec.key,
        from: termStartFor(spec.starts, later.today),
        availability: spec.reservedBy ? 'RESERVED' : 'AVAILABLE',
      });
    }
    // A January lease now starts the following January.
    const january = DEMO_LISTINGS.find((l) => l.starts === 'JAN')!;
    expect((await findListing(t.db, demoListingId(january.key), later.now))?.available_from).toBe(
      '2028-01-01',
    );
  });

  it('leaves real users’ listings alone, and their bookings on demo listings win', async () => {
    const landlord = await insertUser(t.db, { role: 'LANDLORD' });
    const own = await insertListing(t.db, landlord.id, { title: 'A real landlord’s listing' });

    // A real tenant takes the term a demo tenant would otherwise reserve.
    const spec = RESERVED[0]!;
    await seedDemoData(t.db, { today: TODAY, now: NOW });
    const demo = (await findListing(t.db, demoListingId(spec.key), NOW))!;
    await t.db.deleteFrom('bookings').where('listing_id', '=', demo.id).execute();
    const tenant = await insertUser(t.db, { role: 'TENANT' });
    const real = await insertBooking(t.db, demo, tenant.id, {
      status: 'CONFIRMED',
      confirmed_at: new Date(),
    });

    const result = await seedDemoData(t.db, { today: TODAY, now: NOW });
    expect(result.reserved).toBe(RESERVED.length - 1);
    const onDemo = await t.db
      .selectFrom('bookings')
      .select(['id'])
      .where('listing_id', '=', demo.id)
      .execute();
    expect(onDemo).toEqual([{ id: real.id }]);

    const after = await t.db
      .selectFrom('listings')
      .selectAll()
      .where('id', '=', own.id)
      .executeTakeFirstOrThrow();
    expect(after.title).toBe('A real landlord’s listing');
    expect(after.landlord_id).toBe(landlord.id);
  });
});

describe('backfillEmbeddings', () => {
  const countEmbedded = async () =>
    (
      await t.db
        .selectFrom('listings')
        .select((eb) => eb.fn.countAll<number>().as('n'))
        .where('embedding', 'is not', null)
        .executeTakeFirstOrThrow()
    ).n;

  it('embeds every listing once, then only what changed', async () => {
    const total = (
      await t.db
        .selectFrom('listings')
        .select((eb) => eb.fn.countAll<number>().as('n'))
        .executeTakeFirstOrThrow()
    ).n;

    const embedder = fakeEmbedder();
    expect(await backfillEmbeddings(t.db, embedder, { batchSize: 20 })).toEqual({
      embedded: total,
      upToDate: 0,
    });
    expect(embedder.calls.map((batch) => batch.length)).toEqual(
      Array.from({ length: Math.ceil(total / 20) }, (_, i) => Math.min(20, total - i * 20)),
    );
    expect(await countEmbedded()).toBe(total);
    const dims = await t.db
      .selectFrom('listings')
      .select(sql<number>`vector_dims(embedding)`.as('dims'))
      .where('embedding', 'is not', null)
      .limit(1)
      .executeTakeFirstOrThrow();
    expect(dims.dims).toBe(EMBEDDING_DIMENSIONS);

    // Nothing changed: nothing to do.
    expect(await backfillEmbeddings(t.db, fakeEmbedder())).toEqual({
      embedded: 0,
      upToDate: total,
    });

    // An edited description makes just that listing stale.
    const edited = demoListingId(DEMO_LISTINGS[0]!.key);
    await t.db
      .updateTable('listings')
      .set({ description: 'Edited description that is long enough to pass the length check.' })
      .where('id', '=', edited)
      .execute();
    const afterEdit = fakeEmbedder();
    expect(await backfillEmbeddings(t.db, afterEdit)).toEqual({ embedded: 1, upToDate: total - 1 });
    expect(afterEdit.calls.flat()[0]).toContain('Edited description');

    // Re-seeding restores the demo text, which makes it stale again (and only it).
    await seedDemoData(t.db, { today: TODAY, now: NOW });
    expect((await backfillEmbeddings(t.db, fakeEmbedder())).embedded).toBe(1);

    // A different model re-embeds everything.
    expect((await backfillEmbeddings(t.db, fakeEmbedder('another-model'))).embedded).toBe(total);
  });
});
