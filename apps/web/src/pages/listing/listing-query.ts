import { queryOptions } from '@tanstack/react-query';

import { graphql } from '../../gql';
import { type ListingPageQuery } from '../../gql/graphql';
import { execute } from '../../lib/graphql';

const ListingPageDocument = graphql(`
  query ListingPage($id: ID!) {
    listing(id: $id) {
      id
      title
      description
      type
      propertyKind
      bedrooms
      bathrooms
      rentCents
      depositCents
      availableFrom
      leaseMonths
      furnished
      petsAllowed
      utilitiesIncluded
      parking
      laundry
      neighbourhood {
        id
        name
        city
      }
      street
      location {
        lat
        lng
      }
      distances {
        km
        walkMinutes
        landmark {
          id
          name
        }
      }
      status
      availability
      landlord {
        id
        name
        avatarUrl
      }
      isMine
      publishedAt
    }
  }
`);

/** A listing as the listing page shows it. */
export type ListingDetail = NonNullable<ListingPageQuery['listing']>;

/**
 * One listing, cached under `['listing', id]` (mutations that change a listing invalidate
 * that key). `listing` is null for an unknown id, a malformed one, or someone else's draft.
 */
export function listingQuery(id: string) {
  return queryOptions({
    queryKey: ['listing', id],
    queryFn: ({ signal }) => execute(ListingPageDocument, { id }, { signal }),
  });
}
