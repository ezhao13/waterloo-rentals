import { randomUUID } from 'node:crypto';

import type { Role } from '@wr/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ACCESS_POLICY as POLICY, type AccessPolicy as Policy } from '../access-policy.js';
import { insertUser } from '../helpers/factories.js';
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
    if (expected === 'allowed') {
      expect(codes).not.toContain('UNAUTHENTICATED');
      expect(codes).not.toContain('FORBIDDEN');
    } else {
      expect(codes).toEqual([expected]);
      // Denied fields resolve nothing: no data leaks alongside the error.
      expect(Object.values(gqlBody(res).data ?? {}).every((value) => value === null)).toBe(true);
    }
  });
});
