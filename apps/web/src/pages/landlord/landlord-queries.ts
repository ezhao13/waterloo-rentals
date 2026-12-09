import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { type ListingInput, type ListingStatus } from '@wr/shared';

import { graphql } from '../../gql';
import { type LandlordListingFieldsFragment } from '../../gql/graphql';
import { execute } from '../../lib/graphql';

/*
 * What the dashboard shows for each listing. Every write below returns the same fields, so the
 * dashboard's cache can be updated from the answer before the refetch lands.
 */
graphql(`
  fragment LandlordListingFields on Listing {
    id
    title
    status
    availability
    type
    propertyKind
    bedrooms
    bathrooms
    laundry
    rentCents
    availableFrom
    leaseMonths
    neighbourhood {
      id
      name
    }
  }
`);

const LandlordListingsDocument = graphql(`
  query LandlordListings {
    myListings {
      ...LandlordListingFields
    }
  }
`);

const SetListingStatusDocument = graphql(`
  mutation SetListingStatus($id: ID!, $status: ListingStatus!) {
    setListingStatus(id: $id, status: $status) {
      ...LandlordListingFields
    }
  }
`);

const CreateListingDocument = graphql(`
  mutation CreateListing($input: ListingInput!) {
    createListing(input: $input) {
      ...LandlordListingFields
    }
  }
`);

const UpdateListingDocument = graphql(`
  mutation UpdateListing($id: ID!, $input: ListingInput!) {
    updateListing(id: $id, input: $input) {
      ...LandlordListingFields
    }
  }
`);

export type LandlordListing = LandlordListingFieldsFragment;

/** The signed-in landlord's own listings, any status, newest first. */
export const MY_LISTINGS_KEY = ['my-listings'] as const;

export function useMyListings() {
  return useQuery({
    queryKey: MY_LISTINGS_KEY,
    queryFn: async ({ signal }) =>
      (await execute(LandlordListingsDocument, undefined, { signal })).myListings,
  });
}

/**
 * After any write to a listing: show the server's answer in the dashboard at once, then
 * refetch everything that may show the listing (the public lists, the listing itself, and
 * the dashboard, whose availability is derived from bookings).
 */
function afterListingWrite(queryClient: QueryClient, listing: LandlordListing): void {
  queryClient.setQueryData<LandlordListing[]>(MY_LISTINGS_KEY, (rows) => {
    if (!rows) return rows;
    return rows.some((row) => row.id === listing.id)
      ? rows.map((row) => (row.id === listing.id ? listing : row))
      : [listing, ...rows];
  });
  void queryClient.invalidateQueries({ queryKey: ['listings'] });
  void queryClient.invalidateQueries({ queryKey: ['search'] });
  void queryClient.invalidateQueries({ queryKey: ['listing', listing.id] });
  void queryClient.invalidateQueries({ queryKey: MY_LISTINGS_KEY });
}

export function useSetListingStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: ListingStatus }) =>
      (await execute(SetListingStatusDocument, { id, status })).setListingStatus,
    onSuccess: (listing) => afterListingWrite(queryClient, listing),
  });
}

/** New listings start as drafts (the server decides that, not the input). */
export function useCreateListing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ListingInput) =>
      (await execute(CreateListingDocument, { input })).createListing,
    onSuccess: (listing) => afterListingWrite(queryClient, listing),
  });
}

export function useUpdateListing(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ListingInput) =>
      (await execute(UpdateListingDocument, { id, input })).updateListing,
    onSuccess: (listing) => afterListingWrite(queryClient, listing),
  });
}
