import type { Role } from '@wr/shared';

/**
 * Who may call each root field, written out by hand so that changing access is a
 * reviewed edit to this table rather than a side effect of an SDL change.
 *
 * directives.test.ts checks the schema's directives match it; the RBAC matrix
 * (test/integration/rbac.int.test.ts) checks the running API enforces it for
 * anonymous, role-less, tenant and landlord callers.
 */
export type AccessPolicy = 'public' | 'signed-in' | Role[];

export const ACCESS_POLICY: Record<string, AccessPolicy> = {
  'Query.me': 'public',
  'Query.signInOptions': 'public',
  'Query.landmarks': 'public',
  'Query.neighbourhoods': 'public',
  'Query.listing': 'public',
  'Query.listings': 'public',
  'Query.search': 'public',
  'Query.myListings': ['LANDLORD'],
  'Query.landlordBookings': ['LANDLORD'],
  'Query.myBookings': ['TENANT'],
  'Query.booking': 'signed-in',
  'Mutation.chooseRole': 'signed-in',
  'Mutation.createListing': ['LANDLORD'],
  'Mutation.updateListing': ['LANDLORD'],
  'Mutation.setListingStatus': ['LANDLORD'],
  'Mutation.startCheckout': ['TENANT'],
  'Mutation.cancelBooking': ['TENANT'],
  'Mutation.signOut': 'signed-in',
};
