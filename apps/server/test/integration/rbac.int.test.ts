import { randomUUID } from 'node:crypto';

import type { Role } from '@wr/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ACCESS_POLICY as POLICY, type AccessPolicy as Policy } from '../access-policy.js';
import { insertListing, insertUser } from '../helpers/factories.js';
import { createTestApp, gqlBody, type TestApp } from '../helpers/test-app.js';

const LISTING_INPUT = {
  title: 'Bright two-bedroom near campus',
  description:
    'A bright two-bedroom apartment a short walk from the University of Waterloo, with in-building laundry.',
  type: 'ENTIRE_PLACE',
  propertyKind: 'APARTMENT',
  bedrooms: 2,
  bathrooms: 1,
  rentCents: 180_000,
  depositCents: 90_000,
  availableFrom: '2027-05-01',
  leaseMonths: 4,
  furnished: false,
  petsAllowed: false,
  utilitiesIncluded: true,
  parking: false,
  laundry: 'IN_BUILDING',
  neighbourhood: 'northdale',
  street: 'Lester St near Columbia St W',
};

/** One real operation per root field. Ids are random, so nothing here owns anything. */
const OPERATIONS: Record<string, { query: string; variables?: Record<string, unknown> }> = {
  'Query.me': { query: `{ me { id } }` },
  'Query.signInOptions': { query: `{ signInOptions { google devLogin } }` },
  'Query.landmarks': { query: `{ landmarks { id } }` },
  'Query.neighbourhoods': { query: `{ neighbourhoods { id } }` },
  'Query.listing': {
    query: `query ($id: ID!) { listing(id: $id) { id } }`,
    variables: { id: randomUUID() },
  },
  'Query.listings': { query: `{ listings(first: 5) { pageInfo { hasNextPage } } }` },
  'Query.search': { query: `{ search(query: "2-bed under $1000 near campus") { mode } }` },
  'Query.myListings': { query: `{ myListings { id } }` },
  'Query.landlordBookings': { query: `{ landlordBookings { id } }` },
  'Query.myBookings': { query: `{ myBookings { id } }` },
  'Query.booking': {
    query: `query ($id: ID!) { booking(id: $id) { id } }`,
    variables: { id: randomUUID() },
  },
  'Mutation.chooseRole': { query: `mutation { chooseRole(role: TENANT) { id } }` },
  'Mutation.createListing': {
    query: `mutation ($input: ListingInput!) { createListing(input: $input) { id } }`,
    variables: { input: LISTING_INPUT },
  },
  'Mutation.updateListing': {
    query: `mutation ($id: ID!, $input: ListingInput!) { updateListing(id: $id, input: $input) { id } }`,
    variables: { id: randomUUID(), input: LISTING_INPUT },
  },
  'Mutation.setListingStatus': {
    query: `mutation ($id: ID!) { setListingStatus(id: $id, status: PUBLISHED) { id } }`,
    variables: { id: randomUUID() },
  },
  'Mutation.startCheckout': {
    query: `mutation ($id: ID!) { startCheckout(listingId: $id) { url } }`,
    variables: { id: randomUUID() },
  },
  'Mutation.cancelBooking': {
    query: `mutation ($id: ID!) { cancelBooking(id: $id) { id } }`,
    variables: { id: randomUUID() },
  },
  'Mutation.signOut': { query: `mutation { signOut }` },
};

/**
 * What an allowed caller gets back. The operations use random ids, so writes to
 * a listing find nothing; every other field with a resolver must answer cleanly.
 */
const ALLOWED_ERRORS: Record<string, string[]> = {
  'Mutation.updateListing': ['NOT_FOUND'],
  'Mutation.setListingStatus': ['NOT_FOUND'],
};

/** Resolvers that land in later milestones (M4 search, M5 bookings). Until then
 * an allowed caller only has to get past the access check. */
const NOT_BUILT_YET = new Set([
  'Query.search',
  'Query.landlordBookings',
  'Query.myBookings',
  'Query.booking',
  'Mutation.startCheckout',
  'Mutation.cancelBooking',
]);

const SUBJECTS = ['anonymous', 'signed in, no role yet', 'tenant', 'landlord'] as const;
type Subject = (typeof SUBJECTS)[number];
type Outcome = 'allowed' | 'UNAUTHENTICATED' | 'FORBIDDEN';

function expectedOutcome(policy: Policy, subject: Subject): Outcome {
  if (policy === 'public') return 'allowed';
  if (subject === 'anonymous') return 'UNAUTHENTICATED';
  if (policy === 'signed-in') return 'allowed';
  if (subject === 'signed in, no role yet') return 'FORBIDDEN';
  return policy.includes(subject === 'tenant' ? 'TENANT' : 'LANDLORD') ? 'allowed' : 'FORBIDDEN';
}

const ROLE_OF: Record<Exclude<Subject, 'anonymous'>, Role | null> = {
  'signed in, no role yet': null,
  tenant: 'TENANT',
  landlord: 'LANDLORD',
};

let app: TestApp;
beforeAll(async () => {
  app = await createTestApp({ RATE_LIMIT_GRAPHQL_PER_MINUTE: '10000' });
});
afterAll(async () => {
  await app.close();
});

describe('access policy', () => {
  // directives.test.ts checks the schema against the same table.
  it('has one operation for every root field in the policy', () => {
    expect(Object.keys(OPERATIONS).sort()).toEqual(Object.keys(POLICY).sort());
  });
});

describe('RBAC matrix: every root field × every kind of caller', () => {
  const cases = Object.entries(POLICY).flatMap(([field, policy]) =>
    SUBJECTS.map((subject) => ({ field, subject, expected: expectedOutcome(policy, subject) })),
  );

  it.each(cases)('$field as $subject → $expected', async ({ field, subject, expected }) => {
    const operation = OPERATIONS[field];
    if (!operation) throw new Error(`no operation for ${field}`);
    // A fresh user per case, so chooseRole and signOut cannot leak into other cases.
    const cookie =
      subject === 'anonymous'
        ? undefined
        : await app.sessionCookie((await insertUser(app.deps.db, { role: ROLE_OF[subject] })).id);

    const res = await app.graphql(operation.query, operation.variables, { cookie }).expect(200);
    const codes = (gqlBody(res).errors ?? []).map((error) => error.extensions?.code);

    // The document itself must be valid, or "allowed" would pass for the wrong reason.
    expect(codes).not.toContain('GRAPHQL_VALIDATION_FAILED');
    expect(codes).not.toContain('GRAPHQL_PARSE_FAILED');
    if (expected === 'allowed' && NOT_BUILT_YET.has(field)) {
      expect(codes).not.toContain('UNAUTHENTICATED');
      expect(codes).not.toContain('FORBIDDEN');
    } else if (expected === 'allowed') {
      expect(codes).toEqual(ALLOWED_ERRORS[field] ?? []);
    } else {
      expect(codes).toEqual([expected]);
      // Denied fields resolve nothing: no data leaks alongside the error.
      expect(Object.values(gqlBody(res).data ?? {}).every((value) => value === null)).toBe(true);
    }
  });
});

/**
 * The matrix above uses random ids, so it can't see object-level mistakes. This
 * table covers every listing field that takes an id, against real listings in
 * both visibility states, for callers who must not get at someone else's.
 */
describe('object-level access: listings', () => {
  const OWNER_SUBJECTS = [
    'anonymous',
    'other landlord',
    'other tenant',
    'owner, since switched to tenant',
    'owner',
  ] as const;
  type OwnerSubject = (typeof OWNER_SUBJECTS)[number];
  type Target = 'draft' | 'published';
  type ObjectOutcome =
    'visible' | 'hidden' | 'allowed' | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND';

  const WRITE: Record<Target, Record<OwnerSubject, ObjectOutcome>> = {
    // Someone else's draft doesn't exist as far as the caller can tell.
    draft: {
      anonymous: 'UNAUTHENTICATED',
      'other landlord': 'NOT_FOUND',
      'other tenant': 'FORBIDDEN',
      'owner, since switched to tenant': 'FORBIDDEN',
      owner: 'allowed',
    },
    // A published listing is public, so refusing to change it reveals nothing.
    published: {
      anonymous: 'UNAUTHENTICATED',
      'other landlord': 'FORBIDDEN',
      'other tenant': 'FORBIDDEN',
      'owner, since switched to tenant': 'FORBIDDEN',
      owner: 'allowed',
    },
  };

  const EXPECTED: Record<string, Record<Target, Record<OwnerSubject, ObjectOutcome>>> = {
    'Query.listing': {
      // Ownership, not the current role, decides who sees a draft.
      draft: {
        anonymous: 'hidden',
        'other landlord': 'hidden',
        'other tenant': 'hidden',
        'owner, since switched to tenant': 'visible',
        owner: 'visible',
      },
      published: {
        anonymous: 'visible',
        'other landlord': 'visible',
        'other tenant': 'visible',
        'owner, since switched to tenant': 'visible',
        owner: 'visible',
      },
    },
    'Mutation.updateListing': WRITE,
    'Mutation.setListingStatus': WRITE,
  };

  const OPERATION: Record<
    string,
    (id: string, status: string) => { query: string; variables: Record<string, unknown> }
  > = {
    'Query.listing': (id) => ({
      query: `query ($id: ID!) { listing(id: $id) { id } }`,
      variables: { id },
    }),
    'Mutation.updateListing': (id) => ({
      query: `mutation ($id: ID!, $input: ListingInput!) { updateListing(id: $id, input: $input) { id } }`,
      variables: { id, input: LISTING_INPUT },
    }),
    // Sets the status the listing already has, so the owner's case changes nothing.
    'Mutation.setListingStatus': (id, status) => ({
      query: `mutation ($id: ID!, $status: ListingStatus!) { setListingStatus(id: $id, status: $status) { id } }`,
      variables: { id, status },
    }),
  };

  const listings: Record<'owner' | 'former', Record<Target, string>> = {
    owner: { draft: '', published: '' },
    former: { draft: '', published: '' },
  };
  const cookieOf: Partial<Record<OwnerSubject, string>> = {};

  beforeAll(async () => {
    const db = app.deps.db;
    const owner = await insertUser(db, { role: 'LANDLORD' });
    // Listed as a landlord, then switched to tenant from the account page.
    const former = await insertUser(db, { role: 'LANDLORD' });
    for (const [who, user] of [
      ['owner', owner],
      ['former', former],
    ] as const) {
      listings[who].draft = (await insertListing(db, user.id, { status: 'DRAFT' })).id;
      listings[who].published = (await insertListing(db, user.id)).id;
    }
    await db.updateTable('users').set({ role: 'TENANT' }).where('id', '=', former.id).execute();

    cookieOf.owner = await app.sessionCookie(owner.id);
    cookieOf['owner, since switched to tenant'] = await app.sessionCookie(former.id);
    cookieOf['other landlord'] = await app.sessionCookie(
      (await insertUser(db, { role: 'LANDLORD' })).id,
    );
    cookieOf['other tenant'] = await app.sessionCookie(
      (await insertUser(db, { role: 'TENANT' })).id,
    );
  });

  it('covers every listing field that takes an id', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual(Object.keys(OPERATION).sort());
  });

  const cases = Object.entries(EXPECTED).flatMap(([field, byTarget]) =>
    (['draft', 'published'] as const).flatMap((target) =>
      OWNER_SUBJECTS.map((subject) => ({
        field,
        target,
        subject,
        expected: byTarget[target][subject],
      })),
    ),
  );

  it.each(cases)(
    '$field on a $target listing as $subject → $expected',
    async ({ field, target, subject, expected }) => {
      const id =
        listings[subject === 'owner, since switched to tenant' ? 'former' : 'owner'][target];
      const operation = OPERATION[field]!(id, target === 'draft' ? 'DRAFT' : 'PUBLISHED');
      const res = await app
        .graphql(operation.query, operation.variables, { cookie: cookieOf[subject] })
        .expect(200);
      const body = gqlBody<Record<string, { id: string } | null>>(res);
      const codes = (body.errors ?? []).map((error) => error.extensions?.code);
      const value = Object.values(body.data ?? {})[0];

      switch (expected) {
        case 'visible':
        case 'allowed':
          expect(codes).toEqual([]);
          expect(value?.id).toBe(id);
          break;
        case 'hidden':
          expect(codes).toEqual([]);
          expect(value).toBeNull();
          break;
        case 'UNAUTHENTICATED':
        case 'FORBIDDEN':
        case 'NOT_FOUND':
          expect(codes).toEqual([expected]);
          expect(body.data ?? null).toBeNull();
      }
    },
  );
});
