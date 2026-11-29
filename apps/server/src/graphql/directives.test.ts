import { describe, expect, it } from 'vitest';

import { describeRootFieldAccess } from './directives.js';
import { buildSchema } from './schema.js';

const access = describeRootFieldAccess(buildSchema());

describe('root field access rules', () => {
  it('declares exactly one of @public or @auth on every Query and Mutation field', () => {
    const offenders = access.filter((f) => f.access === 'missing' || f.access === 'both');
    expect(offenders).toEqual([]);
  });

  it('matches the reviewed access table (update deliberately when the API changes)', () => {
    const table = Object.fromEntries(
      access.map((f) => [
        `${f.type}.${f.field}`,
        f.access === 'public' ? 'public' : f.roles.length ? f.roles.join('|') : 'signed-in',
      ]),
    );
    expect(table).toEqual({
      'Query.me': 'public',
      'Query.landmarks': 'public',
      'Query.neighbourhoods': 'public',
      'Query.listing': 'public',
      'Query.listings': 'public',
      'Query.search': 'public',
      'Query.myListings': 'LANDLORD',
      'Query.landlordBookings': 'LANDLORD',
      'Query.myBookings': 'TENANT',
      'Query.booking': 'signed-in',
      'Mutation.chooseRole': 'signed-in',
      'Mutation.createListing': 'LANDLORD',
      'Mutation.updateListing': 'LANDLORD',
      'Mutation.setListingStatus': 'LANDLORD',
      'Mutation.startCheckout': 'TENANT',
      'Mutation.cancelBooking': 'TENANT',
      'Mutation.signOut': 'signed-in',
    });
  });
});
