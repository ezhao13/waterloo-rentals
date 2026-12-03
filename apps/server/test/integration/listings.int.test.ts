import { randomUUID } from 'node:crypto';

import {
  findNeighbourhood,
  haversineKm,
  LANDMARKS,
  type LaundryType,
  type LeaseMonths,
  type ListingType,
  type SearchFiltersInput,
} from '@wr/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { UserRow } from '../../src/db/types.js';
import { approximateLocation } from '../../src/modules/listings/location.js';
import { LISTINGS_VERSION } from '../../src/modules/listings/service.js';
import { insertBooking, insertListing, insertUser } from '../helpers/factories.js';
import { createTestApp, gqlBody, type GraphQLResult, type TestApp } from '../helpers/test-app.js';

// ── GraphQL documents and result shapes ─────────────────────────────────────

const LISTING_FIELDS = /* GraphQL */ `
  id title type propertyKind bedrooms bathrooms rentCents depositCents
  availableFrom leaseMonths availableUntil furnished petsAllowed utilitiesIncluded parking laundry
  neighbourhood { id name } street location { lat lng }
  distances { landmark { id } km walkMinutes }
  status availability isMine publishedAt createdAt updatedAt
  landlord { id name avatarUrl }
`;

interface ListingResult {
  id: string;
  title: string;
  type: string;
  propertyKind: string;
  bedrooms: number;
  bathrooms: number;
  rentCents: number;
  depositCents: number;
  availableFrom: string;
  leaseMonths: number;
  availableUntil: string;
  furnished: boolean;
  petsAllowed: boolean;
  utilitiesIncluded: boolean;
  parking: boolean;
  laundry: string;
  neighbourhood: { id: string; name: string };
  street: string;
  location: { lat: number; lng: number };
  distances: { landmark: { id: string }; km: number; walkMinutes: number }[];
  status: string;
  availability: string;
  isMine: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  landlord: { id: string; name: string; avatarUrl: string | null };
}

const LISTING = `query ($id: ID!) { listing(id: $id) { ${LISTING_FIELDS} } }`;
const MY_LISTINGS = `{ myListings { id status } }`;
const CREATE = `mutation ($input: ListingInput!) { createListing(input: $input) { ${LISTING_FIELDS} } }`;
const UPDATE = `mutation ($id: ID!, $input: ListingInput!) {
  updateListing(id: $id, input: $input) { ${LISTING_FIELDS} }
}`;
const SET_STATUS = `mutation ($id: ID!, $status: ListingStatus!) {
  setListingStatus(id: $id, status: $status) { ${LISTING_FIELDS} }
}`;
const LISTINGS = `query ($filters: SearchFiltersInput, $first: Int, $after: String) {
  listings(filters: $filters, first: $first, after: $after) {
    edges { cursor node { id } }
    pageInfo { hasNextPage endCursor }
  }
}`;

interface Page {
  edges: { cursor: string; node: { id: string } }[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}

const LISTING_INPUT = {
  title: 'Sunny two-bedroom by the lake',
  description:
    'A sunny two-bedroom apartment near Laurel Creek, a short bus ride from both universities.',
  type: 'ENTIRE_PLACE',
  propertyKind: 'APARTMENT',
  bedrooms: 2,
  bathrooms: 1.5,
  rentCents: 210_000,
  depositCents: 105_000,
  availableFrom: '2027-09-01',
  leaseMonths: 12,
  furnished: false,
  petsAllowed: true,
  utilitiesIncluded: false,
  parking: true,
  laundry: 'IN_UNIT',
  neighbourhood: 'lakeshore',
  street: 'Lakeshore Rd near Albert St',
};

// ── harness ─────────────────────────────────────────────────────────────────

/** null = real time. Availability and publishing read the app's clock. */
let clock: Date | null = null;
const now = () => clock ?? new Date();

let app: TestApp;
let owner: UserRow;
let rival: UserRow;
const cookies = { owner: '', rival: '', tenant: '' };

beforeAll(async () => {
  app = await createTestApp({ RATE_LIMIT_GRAPHQL_PER_MINUTE: '10000' }, { now });
  owner = await insertUser(app.deps.db, { role: 'LANDLORD', name: 'Olive Owner' });
  rival = await insertUser(app.deps.db, { role: 'LANDLORD', name: 'Rhea Rival' });
  const tenant = await insertUser(app.deps.db, { role: 'TENANT' });
  cookies.owner = await app.sessionCookie(owner.id);
  cookies.rival = await app.sessionCookie(rival.id);
  cookies.tenant = await app.sessionCookie(tenant.id);
});
afterEach(() => {
  clock = null;
});
afterAll(async () => {
  await app.close();
});

async function gql<T>(
  target: TestApp,
  query: string,
  variables?: Record<string, unknown>,
  cookie?: string,
): Promise<GraphQLResult<T>> {
  return gqlBody<T>(await target.graphql(query, variables, { cookie }).expect(200));
}

const codesOf = (body: GraphQLResult<unknown>) =>
  (body.errors ?? []).map((error) => error.extensions?.code);

async function fetchListing(id: string, cookie?: string) {
  const body = await gql<{ listing: ListingResult | null }>(app, LISTING, { id }, cookie);
  expect(body.errors).toBeUndefined();
  return body.data?.listing ?? null;
}

const metresBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  haversineKm(a, b) * 1000;

// ── listing(id) ─────────────────────────────────────────────────────────────

describe('listing(id)', () => {
  it('shows a published listing to everyone, with every field mapped', async () => {
    const id = randomUUID();
    await insertListing(app.deps.db, owner.id, {
      id,
      neighbourhood: 'uptown',
      ...approximateLocation('uptown', id),
      available_from: '2027-10-31',
      lease_months: 4,
    });

    const listing = await fetchListing(id);
    expect(listing).toMatchObject({
      id,
      title: 'Bright two-bedroom near campus',
      type: 'ENTIRE_PLACE',
      propertyKind: 'APARTMENT',
      bedrooms: 2,
      bathrooms: 1,
      rentCents: 180_000,
      depositCents: 90_000,
      availableFrom: '2027-10-31',
      leaseMonths: 4,
      // Oct 31 + 4 months clamps to the end of February (2028 is a leap year).
      availableUntil: '2028-02-29',
      furnished: false,
      petsAllowed: false,
      utilitiesIncluded: false,
      parking: false,
      laundry: 'IN_BUILDING',
      neighbourhood: { id: 'uptown', name: 'Uptown Waterloo' },
      location: approximateLocation('uptown', id),
      status: 'PUBLISHED',
      availability: 'AVAILABLE',
      isMine: false,
      landlord: { id: owner.id, name: 'Olive Owner', avatarUrl: null },
    });
    expect(listing?.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
    const km = listing?.distances.map((d) => d.km) ?? [];
    expect(km).toHaveLength(Object.keys(LANDMARKS).length);
    expect(km).toEqual([...km].sort((a, b) => a - b));

    expect((await fetchListing(id, cookies.owner))?.isMine).toBe(true);
    expect((await fetchListing(id, cookies.rival))?.isMine).toBe(false);
  });

  it('hides drafts and archived listings from everyone but their landlord', async () => {
    for (const status of ['DRAFT', 'ARCHIVED'] as const) {
      const { id } = await insertListing(app.deps.db, owner.id, { status });
      expect(await fetchListing(id)).toBeNull();
      expect(await fetchListing(id, cookies.rival)).toBeNull();
      expect(await fetchListing(id, cookies.tenant)).toBeNull();
      expect(await fetchListing(id, cookies.owner)).toMatchObject({ id, status, isMine: true });
    }
  });

  it('answers null, not an error, for ids that match nothing', async () => {
    for (const id of [randomUUID(), 'not-an-id', "1' OR '1'='1", '', '0'.repeat(10_000)]) {
      expect(await fetchListing(id)).toBeNull();
    }
  });
});

// ── availability ────────────────────────────────────────────────────────────

describe('availability', () => {
  const term = { available_from: '2027-05-01', lease_months: 8 as LeaseMonths };
  const newTenant = async () => (await insertUser(app.deps.db, { role: 'TENANT' })).id;

  /** A listing for `term`, with one booking by a fresh tenant if given. */
  async function listingWith(booking?: Parameters<typeof insertBooking>[3]) {
    const listing = await insertListing(app.deps.db, owner.id, term);
    if (booking) await insertBooking(app.deps.db, listing, await newTenant(), booking);
    return listing.id;
  }

  it('comes from the bookings that overlap the listing’s term', async () => {
    const hour = 60 * 60_000;
    const cases: [string, string][] = [
      [await listingWith(), 'AVAILABLE'],
      [await listingWith({ hold_expires_at: new Date(Date.now() + hour) }), 'ON_HOLD'],
      [await listingWith({ status: 'CONFIRMED', confirmed_at: new Date() }), 'RESERVED'],
      // Overlapping only part of the term still takes it.
      [
        await listingWith({
          status: 'CONFIRMED',
          confirmed_at: new Date(),
          move_in: '2027-12-01',
          move_out: '2028-04-01',
        }),
        'RESERVED',
      ],
      // A hold that ran out no longer counts, even before a sweep marks it EXPIRED.
      [await listingWith({ hold_expires_at: new Date(Date.now() - 1000) }), 'AVAILABLE'],
      [await listingWith({ status: 'CANCELLED' }), 'AVAILABLE'],
      [await listingWith({ status: 'EXPIRED' }), 'AVAILABLE'],
      // The previous term, ending the day this one starts (move_out is exclusive).
      [
        await listingWith({
          status: 'CONFIRMED',
          confirmed_at: new Date(),
          move_in: '2027-01-01',
          move_out: '2027-05-01',
        }),
        'AVAILABLE',
      ],
    ];
    for (const [id, availability] of cases) {
      expect({ id, availability: (await fetchListing(id))?.availability }).toEqual({
        id,
        availability,
      });
    }
  });

  it('follows the app’s clock, so a hold stops counting the moment it expires', async () => {
    const expiresAt = new Date(Date.now() + 10 * 60_000);
    const id = await listingWith({ hold_expires_at: expiresAt });
    clock = new Date(expiresAt.getTime() - 1);
    expect((await fetchListing(id))?.availability).toBe('ON_HOLD');
    clock = expiresAt;
    expect((await fetchListing(id))?.availability).toBe('AVAILABLE');
  });
});

// ── myListings ──────────────────────────────────────────────────────────────

describe('myListings', () => {
  it('lists the landlord’s own listings in every status, newest first, and nobody else’s', async () => {
    const landlord = await insertUser(app.deps.db, { role: 'LANDLORD' });
    const base = Date.now() - 60_000;
    const ids = [];
    for (const [i, status] of (['PUBLISHED', 'DRAFT', 'ARCHIVED'] as const).entries()) {
      const listing = await insertListing(app.deps.db, landlord.id, {
        status,
        created_at: new Date(base + i * 1000),
      });
      ids.push({ id: listing.id, status });
    }
    await insertListing(app.deps.db, rival.id);

    const body = await gql<{ myListings: { id: string; status: string }[] }>(
      app,
      MY_LISTINGS,
      {},
      await app.sessionCookie(landlord.id),
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.myListings).toEqual(ids.reverse());
  });
});

// ── createListing / updateListing / setListingStatus ────────────────────────

describe('createListing', () => {
  it('creates a draft owned by the landlord, pinned near its neighbourhood', async () => {
    const before = await app.deps.cache.version(LISTINGS_VERSION);
    const body = await gql<{ createListing: ListingResult }>(
      app,
      CREATE,
      { input: LISTING_INPUT },
      cookies.owner,
    );
    expect(body.errors).toBeUndefined();
    const created = body.data!.createListing;
    expect(created).toMatchObject({
      title: LISTING_INPUT.title,
      rentCents: 210_000,
      bathrooms: 1.5,
      availableUntil: '2028-09-01',
      neighbourhood: { id: 'lakeshore' },
      status: 'DRAFT',
      availability: 'AVAILABLE',
      isMine: true,
      publishedAt: null,
      landlord: { id: owner.id },
    });
    expect(created.location).toEqual(approximateLocation('lakeshore', created.id));
    expect(metresBetween(created.location, findNeighbourhood('lakeshore')!)).toBeLessThanOrEqual(
      460,
    );
    expect(await app.deps.cache.version(LISTINGS_VERSION)).toBe((before ?? 0) + 1);
    // A draft is invisible to everyone else.
    expect(await fetchListing(created.id)).toBeNull();
  });

  it('rejects invalid input field by field and stores nothing', async () => {
    const count = async () =>
      (
        await app.deps.db
          .selectFrom('listings')
          .select((eb) => eb.fn.countAll<number>().as('n'))
          .where('landlord_id', '=', owner.id)
          .executeTakeFirstOrThrow()
      ).n;
    const before = await count();

    const body = await gql<{ createListing: ListingResult }>(
      app,
      CREATE,
      {
        input: {
          ...LISTING_INPUT,
          title: 'Short',
          depositCents: 300_000,
          neighbourhood: 'atlantis',
        },
      },
      cookies.owner,
    );
    expect(codesOf(body)).toEqual(['BAD_USER_INPUT']);
    expect(body.data).toBeNull();
    const fieldErrors = body.errors?.[0]?.extensions?.fieldErrors as Record<string, string[]>;
    expect(Object.keys(fieldErrors).sort()).toEqual(['depositCents', 'neighbourhood', 'title']);
    expect(await count()).toBe(before);
  });
});

describe('updateListing', () => {
  it('replaces the fields of the landlord’s own listing and moves the pin with the neighbourhood', async () => {
    const { id, published_at } = await insertListing(app.deps.db, owner.id);
    const before = await app.deps.cache.version(LISTINGS_VERSION);

    const body = await gql<{ updateListing: ListingResult }>(
      app,
      UPDATE,
      {
        id,
        input: { ...LISTING_INPUT, neighbourhood: 'doon', rentCents: 99_000, depositCents: 50_000 },
      },
      cookies.owner,
    );
    expect(body.errors).toBeUndefined();
    expect(body.data?.updateListing).toMatchObject({
      id,
      title: LISTING_INPUT.title,
      rentCents: 99_000,
      depositCents: 50_000,
      neighbourhood: { id: 'doon' },
      location: approximateLocation('doon', id),
      // Editing doesn't change whether, or since when, the listing is published.
      status: 'PUBLISHED',
      publishedAt: published_at?.toISOString(),
    });
    expect(await app.deps.cache.version(LISTINGS_VERSION)).toBe((before ?? 0) + 1);
  });

  it('refuses other landlords: FORBIDDEN on a listing they can see, NOT_FOUND on one they can’t', async () => {
    const published = await insertListing(app.deps.db, owner.id);
    const draft = await insertListing(app.deps.db, owner.id, { status: 'DRAFT' });
    const cases: [string, string][] = [
      [published.id, 'FORBIDDEN'],
      [draft.id, 'NOT_FOUND'],
      [randomUUID(), 'NOT_FOUND'],
      ['not-an-id', 'NOT_FOUND'],
    ];
    for (const [id, code] of cases) {
      const body = await gql(app, UPDATE, { id, input: LISTING_INPUT }, cookies.rival);
      expect({ id, codes: codesOf(body), data: body.data }).toEqual({
        id,
        codes: [code],
        data: null,
      });
    }
    const rows = await app.deps.db
      .selectFrom('listings')
      .select(['title', 'landlord_id'])
      .where('id', 'in', [published.id, draft.id])
      .execute();
    expect(rows).toEqual([
      { title: published.title, landlord_id: owner.id },
      { title: draft.title, landlord_id: owner.id },
    ]);
  });
});

describe('setListingStatus', () => {
  async function setStatus(id: string, status: string, cookie = cookies.owner) {
    return gql<{ setListingStatus: ListingResult }>(app, SET_STATUS, { id, status }, cookie);
  }

  it('stamps publishedAt on publishing, keeps it when published again, and re-stamps after archiving', async () => {
    const t0 = Math.ceil(Date.now() / 1000) * 1000;
    const created = await gql<{ createListing: ListingResult }>(
      app,
      CREATE,
      { input: LISTING_INPUT },
      cookies.owner,
    );
    const id = created.data!.createListing.id;

    clock = new Date(t0 + 1000);
    expect((await setStatus(id, 'PUBLISHED')).data?.setListingStatus).toMatchObject({
      status: 'PUBLISHED',
      publishedAt: new Date(t0 + 1000).toISOString(),
    });
    expect(await fetchListing(id)).not.toBeNull();

    clock = new Date(t0 + 2000);
    expect((await setStatus(id, 'PUBLISHED')).data?.setListingStatus.publishedAt).toBe(
      new Date(t0 + 1000).toISOString(),
    );

    const before = await app.deps.cache.version(LISTINGS_VERSION);
    expect((await setStatus(id, 'ARCHIVED')).data?.setListingStatus.status).toBe('ARCHIVED');
    expect(await app.deps.cache.version(LISTINGS_VERSION)).toBe((before ?? 0) + 1);
    expect(await fetchListing(id)).toBeNull();

    clock = new Date(t0 + 3000);
    expect((await setStatus(id, 'PUBLISHED')).data?.setListingStatus.publishedAt).toBe(
      new Date(t0 + 3000).toISOString(),
    );
  });

  it('refuses other landlords the same way updateListing does', async () => {
    const published = await insertListing(app.deps.db, owner.id);
    const draft = await insertListing(app.deps.db, owner.id, { status: 'DRAFT' });
    expect(codesOf(await setStatus(published.id, 'ARCHIVED', cookies.rival))).toEqual([
      'FORBIDDEN',
    ]);
    expect(codesOf(await setStatus(draft.id, 'PUBLISHED', cookies.rival))).toEqual(['NOT_FOUND']);
    expect((await fetchListing(published.id))?.status).toBe('PUBLISHED');
    expect(await fetchListing(draft.id)).toBeNull();
  });
});

// ── listings(filters, first, after) ─────────────────────────────────────────

describe('listings', () => {
  /** A private database whose published listings are exactly ROWS. */
  let browse: TestApp;

  interface Row {
    key: string;
    neighbourhood: string;
    rent: number;
    bedrooms: number;
    bathrooms?: number;
    type?: ListingType;
    furnished?: boolean;
    pets?: boolean;
    utilities?: boolean;
    parking?: boolean;
    laundry?: LaundryType;
    lease: LeaseMonths;
    from: string;
    minutesAgo: number;
    title?: string;
  }

  // Fixed ids, so pins (derived from the id) and id tie-breaks are the same every run.
  const ROWS: (Row & { id: string })[] = (
    [
      {
        key: 'a',
        neighbourhood: 'northdale',
        rent: 90_000,
        bedrooms: 1,
        furnished: true,
        laundry: 'IN_UNIT',
        lease: 4,
        from: '2027-01-01',
        minutesAgo: 60,
      },
      {
        key: 'b',
        neighbourhood: 'uptown',
        rent: 120_000,
        bedrooms: 2,
        type: 'PRIVATE_ROOM',
        laundry: 'NONE',
        lease: 8,
        from: '2027-05-01',
        minutesAgo: 50,
      },
      {
        key: 'c',
        neighbourhood: 'downtown-kitchener',
        rent: 150_000,
        bedrooms: 3,
        pets: true,
        parking: true,
        lease: 12,
        from: '2027-09-01',
        minutesAgo: 40,
      },
      // Ties: same rent as b, same publish time as c.
      {
        key: 'd',
        neighbourhood: 'lakeshore',
        rent: 120_000,
        bedrooms: 2,
        utilities: true,
        lease: 4,
        from: '2027-05-01',
        minutesAgo: 40,
      },
      {
        key: 'e',
        neighbourhood: 'doon',
        rent: 75_000,
        bedrooms: 0,
        lease: 12,
        from: '2027-01-01',
        minutesAgo: 30,
      },
      {
        key: 'f',
        neighbourhood: 'beechwood',
        rent: 210_000,
        bedrooms: 4,
        bathrooms: 2.5,
        laundry: 'IN_UNIT',
        lease: 12,
        from: '2027-09-01',
        minutesAgo: 20,
      },
      {
        key: 'g',
        neighbourhood: 'mary-allen',
        rent: 99_500,
        bedrooms: 1,
        lease: 8,
        from: '2027-01-01',
        minutesAgo: 10,
        title: 'Quiet room above a bakery on King St',
      },
    ] satisfies Row[]
  ).map((row, i) => ({ ...row, id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}` }));

  const byKey = new Map(ROWS.map((row) => [row.key, row]));
  const keyOf = new Map(ROWS.map((row) => [row.id, row.key]));
  let base = 0;
  const publishedAt = (row: Row) => base - row.minutesAgo * 60_000;
  const location = (row: Row & { id: string }) => approximateLocation(row.neighbourhood, row.id);

  beforeAll(async () => {
    browse = await createTestApp({ RATE_LIMIT_GRAPHQL_PER_MINUTE: '10000' }, { now });
    const landlord = await insertUser(browse.deps.db, { role: 'LANDLORD' });
    base = Date.now();
    for (const row of ROWS) {
      await insertListing(browse.deps.db, landlord.id, {
        id: row.id,
        title: row.title ?? `Listing ${row.key} in ${row.neighbourhood}`,
        listing_type: row.type ?? 'ENTIRE_PLACE',
        bedrooms: row.bedrooms,
        bathrooms: row.bathrooms ?? 1,
        rent_cents: row.rent,
        deposit_cents: row.rent / 2,
        available_from: row.from,
        lease_months: row.lease,
        furnished: row.furnished ?? false,
        pets_allowed: row.pets ?? false,
        utilities_included: row.utilities ?? false,
        parking: row.parking ?? false,
        laundry: row.laundry ?? 'IN_BUILDING',
        neighbourhood: row.neighbourhood,
        ...location(row),
        published_at: new Date(publishedAt(row)),
      });
    }
    // Never listed: a draft and an archived listing that match every filter below.
    await insertListing(browse.deps.db, landlord.id, { status: 'DRAFT', rent_cents: 100_000 });
    await insertListing(browse.deps.db, landlord.id, {
      status: 'ARCHIVED',
      rent_cents: 100_000,
      published_at: new Date(),
    });
  });
  afterAll(async () => {
    await browse.close();
  });

  async function page(variables: { filters?: SearchFiltersInput; first?: number; after?: string }) {
    return gql<{ listings: Page }>(browse, LISTINGS, variables);
  }

  /** Every page in order, `first` at a time. */
  async function allPages(filters: SearchFiltersInput, first: number) {
    const keys: string[] = [];
    let after: string | undefined;
    for (let pages = 1; ; pages++) {
      const body = await page({ filters, first, after });
      expect(body.errors).toBeUndefined();
      const { edges, pageInfo } = body.data!.listings;
      keys.push(...edges.map((edge) => keyOf.get(edge.node.id) ?? edge.node.id));
      expect(pageInfo.endCursor).toBe(edges.at(-1)?.cursor ?? null);
      if (!pageInfo.hasNextPage) return { keys, pages };
      // A cursor that doesn't advance would page forever.
      if (pages > ROWS.length) throw new Error(`still paging after ${pages} pages: ${keys.join()}`);
      after = pageInfo.endCursor!;
    }
  }

  const keys = (rows: Row[]) => rows.map((row) => row.key);
  const sortedBy = (compare: (a: Row & { id: string }, b: Row & { id: string }) => number) =>
    keys([...ROWS].sort(compare));
  const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
  const km = (row: Row & { id: string }) => haversineKm(LANDMARKS.UWATERLOO, location(row));

  it('pages through every published listing exactly once, in each order', async () => {
    const orders: [SearchFiltersInput, string[]][] = [
      [{}, sortedBy((a, b) => publishedAt(b) - publishedAt(a) || byId(b, a))],
      [{ sort: 'NEWEST' }, sortedBy((a, b) => publishedAt(b) - publishedAt(a) || byId(b, a))],
      [{ sort: 'PRICE_ASC' }, sortedBy((a, b) => a.rent - b.rent || byId(a, b))],
      [{ sort: 'PRICE_DESC' }, sortedBy((a, b) => b.rent - a.rent || byId(b, a))],
      [
        { sort: 'DISTANCE', near: 'UWATERLOO', maxDistanceKm: 15 },
        sortedBy((a, b) => km(a) - km(b) || byId(a, b)),
      ],
    ];
    // The fixture really has the ties the keyset must break by id.
    expect(sortedBy((a, b) => publishedAt(b) - publishedAt(a) || byId(b, a))).toContain('d');
    for (const [filters, expected] of orders) {
      for (const first of [1, 2, 3, 7, 50]) {
        const { keys: got, pages } = await allPages(filters, first);
        expect({ filters, first, got }).toEqual({ filters, first, got: expected });
        expect(pages).toBe(Math.max(1, Math.ceil(ROWS.length / first)));
      }
    }
  });

  it('continues after the cursor even when a newer listing appears between pages', async () => {
    const first = await page({ first: 3 });
    const seen = first.data!.listings.edges.map((edge) => edge.node.id);

    const landlord = await insertUser(browse.deps.db, { role: 'LANDLORD' });
    const newer = await insertListing(browse.deps.db, landlord.id, { published_at: new Date() });
    try {
      const rest = await allPagesAfter(first.data!.listings.pageInfo.endCursor!);
      expect(rest).not.toContain(newer.id);
      expect([...seen, ...rest].map((id) => keyOf.get(id))).toEqual(
        sortedBy((a, b) => publishedAt(b) - publishedAt(a) || byId(b, a)),
      );
    } finally {
      await browse.deps.db.deleteFrom('listings').where('id', '=', newer.id).execute();
    }

    async function allPagesAfter(after: string) {
      const body = await page({ first: 50, after });
      expect(body.errors).toBeUndefined();
      return body.data!.listings.edges.map((edge) => edge.node.id);
    }
  });

  it('applies each filter, with inclusive bounds', async () => {
    const near = (row: Row & { id: string }) => km(row) <= 1.5;
    const cases: [SearchFiltersInput, (row: Row & { id: string }) => boolean][] = [
      [{ minBedrooms: 2 }, (r) => r.bedrooms >= 2],
      [{ maxBedrooms: 1 }, (r) => r.bedrooms <= 1],
      [{ minBathrooms: 2 }, (r) => (r.bathrooms ?? 1) >= 2],
      [
        { minRentCents: 99_500, maxRentCents: 150_000 },
        (r) => r.rent >= 99_500 && r.rent <= 150_000,
      ],
      [{ type: 'PRIVATE_ROOM' }, (r) => r.type === 'PRIVATE_ROOM'],
      [{ furnished: true }, (r) => r.furnished === true],
      [{ petsAllowed: true }, (r) => r.pets === true],
      [{ utilitiesIncluded: true }, (r) => r.utilities === true],
      [{ parking: false }, (r) => r.parking !== true],
      [{ inUnitLaundry: true }, (r) => r.laundry === 'IN_UNIT'],
      [{ inUnitLaundry: false }, (r) => r.laundry !== 'IN_UNIT'],
      [{ leaseMonths: 12 }, (r) => r.lease === 12],
      [{ moveInFrom: '2027-05-01' }, (r) => r.from >= '2027-05-01'],
      [{ moveInTo: '2027-01-01' }, (r) => r.from <= '2027-01-01'],
      // "near" without a distance means within 1.5 km.
      [{ near: 'UWATERLOO' }, near],
      [{ near: 'UWATERLOO', maxDistanceKm: 1.5 }, near],
      [
        { minBedrooms: 1, maxRentCents: 125_000, leaseMonths: 8 },
        (r) => r.bedrooms >= 1 && r.rent <= 125_000 && r.lease === 8,
      ],
      [{ semanticQuery: 'bakery' }, (r) => r.key === 'g'],
      // Only stop words: no keyword constraint at all.
      [{ semanticQuery: 'the' }, () => true],
      [{ minRentCents: 900_000 }, () => false],
    ];
    for (const [filters, predicate] of cases) {
      const body = await page({ filters, first: 50 });
      expect(body.errors).toBeUndefined();
      const got = body.data!.listings.edges.map((edge) => keyOf.get(edge.node.id)).sort();
      const expected = ROWS.filter(predicate).map((row) => row.key);
      expect({ filters, got }).toEqual({ filters, got: expected });
    }
    // The distance case is a real split, not everything or nothing.
    expect(ROWS.filter(near).length).toBeGreaterThan(0);
    expect(ROWS.filter(near).length).toBeLessThan(ROWS.length);
  });

  it('ends cleanly when nothing matches', async () => {
    const body = await page({ filters: { minRentCents: 900_000 } });
    expect(body.data?.listings).toEqual({
      edges: [],
      pageInfo: { hasNextPage: false, endCursor: null },
    });
  });

  it('rejects bad paging arguments and filters with field errors', async () => {
    const priceCursor = (await page({ filters: { sort: 'PRICE_ASC' }, first: 1 })).data!.listings
      .pageInfo.endCursor!;
    const cases: [Parameters<typeof page>[0], string][] = [
      [{ first: 0 }, 'first'],
      [{ first: -1 }, 'first'],
      [{ first: 51 }, 'first'],
      [{ after: 'not-a-cursor' }, 'after'],
      // A cursor only works for the order it came from.
      [{ after: priceCursor }, 'after'],
      [{ filters: { minBedrooms: 3, maxBedrooms: 1 } }, 'filters.maxBedrooms'],
      [{ filters: { maxDistanceKm: 99 } }, 'filters.maxDistanceKm'],
    ];
    for (const [variables, field] of cases) {
      const body = await page(variables);
      const fieldErrors = body.errors?.[0]?.extensions?.fieldErrors as Record<string, unknown>;
      expect({ variables, codes: codesOf(body), fields: Object.keys(fieldErrors ?? {}) }).toEqual({
        variables,
        codes: ['BAD_USER_INPUT'],
        fields: [field],
      });
    }
  });

  it('sorts by DISTANCE only when there is a landmark to measure from', async () => {
    const withoutLandmark = await allPages({ sort: 'DISTANCE' }, 50);
    const newest = await allPages({}, 50);
    expect(withoutLandmark.keys).toEqual(newest.keys);
    expect(byKey.size).toBe(ROWS.length);
  });
});
