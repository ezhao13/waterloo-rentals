import { findNeighbourhood, leaseEndExclusive } from '@wr/shared';

import { landmarkDistances } from '../../modules/geo/distances.js';
import {
  createListing,
  getListing,
  listListings,
  listMyListings,
  setListingStatus,
  updateListing,
} from '../../modules/listings/service.js';
import type {
  LandlordResolvers,
  ListingResolvers,
  MutationResolvers,
  QueryResolvers,
} from '../generated/resolvers-types.js';
import { requireViewer } from './viewer.js';

/**
 * Listings. Roles are checked by the @auth directive before these run;
 * ownership is checked by the service, which only writes rows the viewer owns.
 */
export const listingQueries: Pick<QueryResolvers, 'listing' | 'listings' | 'myListings'> = {
  listing: (_parent, { id }, { deps, viewer }) => getListing(deps, viewer, id),
  listings: (_parent, args, { deps }) => listListings(deps, args),
  myListings: (_parent, _args, context) => listMyListings(context.deps, requireViewer(context)),
};

export const listingMutations: Pick<
  MutationResolvers,
  'createListing' | 'updateListing' | 'setListingStatus'
> = {
  createListing: (_parent, { input }, context) =>
    createListing(context.deps, requireViewer(context), input),
  updateListing: (_parent, { id, input }, context) =>
    updateListing(context.deps, requireViewer(context), id, input),
  setListingStatus: (_parent, { id, status }, context) =>
    setListingStatus(context.deps, requireViewer(context), id, status),
};

export const Listing: ListingResolvers = {
  type: (listing) => listing.listing_type,
  propertyKind: (listing) => listing.property_kind,
  rentCents: (listing) => listing.rent_cents,
  depositCents: (listing) => listing.deposit_cents,
  availableFrom: (listing) => listing.available_from,
  leaseMonths: (listing) => listing.lease_months,
  availableUntil: (listing) => leaseEndExclusive(listing.available_from, listing.lease_months),
  petsAllowed: (listing) => listing.pets_allowed,
  utilitiesIncluded: (listing) => listing.utilities_included,
  neighbourhood: (listing) => {
    const neighbourhood = findNeighbourhood(listing.neighbourhood);
    // Input is validated against the same list, so this means bad data in the table.
    if (!neighbourhood) throw new Error(`listing ${listing.id}: unknown neighbourhood`);
    return neighbourhood;
  },
  location: (listing) => ({ lat: listing.lat, lng: listing.lng }),
  distances: (listing) => landmarkDistances(listing),
  isMine: (listing, _args, { viewer }) => viewer?.id === listing.landlord_id,
  publishedAt: (listing) => listing.published_at,
  createdAt: (listing) => listing.created_at,
  updatedAt: (listing) => listing.updated_at,
};

export const Landlord: LandlordResolvers = {
  avatarUrl: (landlord) => landlord.avatar_url,
};
