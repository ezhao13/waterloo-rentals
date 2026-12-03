import { createHash } from 'node:crypto';

import { leaseEndExclusive, nextTermStarts, type IsoDate, type Role } from '@wr/shared';

import { approximateLocation } from '../../modules/listings/location.js';
import type { Db } from '../pool.js';
import type { NewListing } from '../types.js';
import {
  DEMO_LANDLORDS,
  DEMO_LISTINGS,
  DEMO_TENANTS,
  demoEmail,
  type DemoListing,
  type TermStart,
} from './data.js';

const TERM_MONTH: Record<TermStart, string> = { JAN: '01', MAY: '05', SEP: '09' };

/** The next start of that term on or after `today`. */
export function termStartFor(starts: TermStart, today: IsoDate): IsoDate {
  const start = nextTermStarts(today, 3).find((date) => date.slice(5, 7) === TERM_MONTH[starts]);
  if (!start) throw new Error(`no ${starts} term start after ${today}`);
  return start;
}

const digest = (text: string) => createHash('sha256').update(text).digest();

/** A stable id for a seed key: an RFC 9562 version 8 (custom) UUID from a hash. */
export function demoListingId(key: string): string {
  const bytes = digest(`wr-seed:${key}`).subarray(0, 16);
  bytes.writeUInt8((bytes.readUInt8(6) & 0x0f) | 0x80, 6);
  bytes.writeUInt8((bytes.readUInt8(8) & 0x3f) | 0x80, 8);
  return bytes.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

const HOUR = 3_600_000;

/** Posted within the last four weeks; the same age every time the seed runs. */
function publishedAt(key: string, now: Date): Date {
  const hoursAgo = 1 + (digest(`wr-seed-age:${key}`).readUInt32BE(0) % (28 * 24));
  return new Date(now.getTime() - hoursAgo * HOUR);
}

function toRow(spec: DemoListing, landlordId: string, today: IsoDate, now: Date) {
  const id = demoListingId(spec.key);
  const published = publishedAt(spec.key, now);
  return {
    id,
    landlord_id: landlordId,
    title: spec.title,
    description: spec.description,
    listing_type: spec.type,
    property_kind: spec.propertyKind,
    bedrooms: spec.bedrooms,
    bathrooms: spec.bathrooms,
    rent_cents: spec.rent * 100,
    deposit_cents: spec.deposit * 100,
    available_from: termStartFor(spec.starts, today),
    lease_months: spec.leaseMonths,
    furnished: spec.furnished,
    pets_allowed: spec.petsAllowed,
    utilities_included: spec.utilitiesIncluded,
    parking: spec.parking,
    laundry: spec.laundry,
    neighbourhood: spec.neighbourhood,
    street: spec.street,
    ...approximateLocation(spec.neighbourhood, id),
    status: 'PUBLISHED',
    published_at: published,
    created_at: new Date(published.getTime() - 2 * HOUR),
  } satisfies NewListing;
}

async function upsertPeople(
  db: Db,
  kind: 'landlord' | 'tenant',
  people: Record<string, string>,
  role: Role,
): Promise<Map<string, string>> {
  const rows = await db
    .insertInto('users')
    .values(
      Object.entries(people).map(([key, name]) => ({
        email: demoEmail(kind, key),
        name,
        role,
        google_sub: null,
      })),
    )
    .onConflict((oc) =>
      oc.column('email').doUpdateSet((eb) => ({
        name: eb.ref('excluded.name'),
        role: eb.ref('excluded.role'),
      })),
    )
    .returning(['id', 'email'])
    .execute();
  const idByEmail = new Map(rows.map((row) => [row.email, row.id]));
  return new Map(
    Object.keys(people).map((key) => {
      const id = idByEmail.get(demoEmail(kind, key));
      if (!id) throw new Error(`demo ${kind} ${key} was not saved`);
      return [key, id];
    }),
  );
}

export interface SeedResult {
  landlords: number;
  listings: number;
  /** Reserved listings whose demo booking was (re)created. */
  reserved: number;
}

/**
 * Loads the demo landlords and listings. Safe to re-run: rows are upserted by
 * stable ids, so a second run updates them in place and moves every term to
 * the next matching start after `today`. Nothing that belongs to real users is
 * touched, apart from the demo bookings being skipped where a real booking
 * already holds the term.
 */
export async function seedDemoData(
  db: Db,
  { today, now }: { today: IsoDate; now: Date },
): Promise<SeedResult> {
  return db.transaction().execute(async (trx) => {
    const landlords = await upsertPeople(trx, 'landlord', DEMO_LANDLORDS, 'LANDLORD');
    const tenants = await upsertPeople(trx, 'tenant', DEMO_TENANTS, 'TENANT');

    const listings = DEMO_LISTINGS.map((spec) => {
      const landlordId = landlords.get(spec.landlord);
      if (!landlordId) throw new Error(`unknown demo landlord ${spec.landlord}`);
      return { spec, row: toRow(spec, landlordId, today, now) };
    });
    await trx
      .insertInto('listings')
      .values(listings.map(({ row }) => row))
      .onConflict((oc) =>
        oc.column('id').doUpdateSet((eb) => ({
          landlord_id: eb.ref('excluded.landlord_id'),
          title: eb.ref('excluded.title'),
          description: eb.ref('excluded.description'),
          listing_type: eb.ref('excluded.listing_type'),
          property_kind: eb.ref('excluded.property_kind'),
          bedrooms: eb.ref('excluded.bedrooms'),
          bathrooms: eb.ref('excluded.bathrooms'),
          rent_cents: eb.ref('excluded.rent_cents'),
          deposit_cents: eb.ref('excluded.deposit_cents'),
          available_from: eb.ref('excluded.available_from'),
          lease_months: eb.ref('excluded.lease_months'),
          furnished: eb.ref('excluded.furnished'),
          pets_allowed: eb.ref('excluded.pets_allowed'),
          utilities_included: eb.ref('excluded.utilities_included'),
          parking: eb.ref('excluded.parking'),
          laundry: eb.ref('excluded.laundry'),
          neighbourhood: eb.ref('excluded.neighbourhood'),
          street: eb.ref('excluded.street'),
          lat: eb.ref('excluded.lat'),
          lng: eb.ref('excluded.lng'),
          status: eb.ref('excluded.status'),
          published_at: eb.ref('excluded.published_at'),
          created_at: eb.ref('excluded.created_at'),
        })),
      )
      .execute();

    // Demo bookings follow the terms: drop the old ones and book the current terms.
    await trx
      .deleteFrom('bookings')
      .where('tenant_id', 'in', [...tenants.values()])
      .execute();
    const bookings = listings.flatMap(({ spec, row }) => {
      if (!spec.reservedBy) return [];
      const tenantId = tenants.get(spec.reservedBy);
      if (!tenantId) throw new Error(`unknown demo tenant ${spec.reservedBy}`);
      const confirmedAt = new Date(Math.min(now.getTime(), row.published_at.getTime() + 48 * HOUR));
      return [
        {
          listing_id: row.id,
          tenant_id: tenantId,
          move_in: row.available_from,
          move_out: leaseEndExclusive(row.available_from, row.lease_months),
          status: 'CONFIRMED' as const,
          deposit_cents: row.deposit_cents,
          hold_expires_at: confirmedAt,
          confirmed_at: confirmedAt,
        },
      ];
    });
    // DO NOTHING also covers the exclusion constraint: a term a real tenant
    // already booked stays theirs.
    const reserved = bookings.length
      ? await trx
          .insertInto('bookings')
          .values(bookings)
          .onConflict((oc) => oc.doNothing())
          .returning('id')
          .execute()
      : [];

    return { landlords: landlords.size, listings: listings.length, reserved: reserved.length };
  });
}
