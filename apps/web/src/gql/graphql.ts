/* eslint-disable */
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** Derived from bookings that overlap the listing's lease term. */
export type Availability =
  | 'AVAILABLE'
  /** A tenant is paying the deposit right now. */
  | 'ON_HOLD'
  | 'RESERVED';

export type BookingStatus =
  | 'CANCELLED'
  | 'CONFIRMED'
  | 'EXPIRED'
  | 'PENDING_PAYMENT'
  | 'REFUNDED';

export type LandmarkId =
  | 'CONESTOGA_DOON'
  | 'DOWNTOWN_KITCHENER'
  | 'LAURIER'
  | 'UPTOWN_WATERLOO'
  | 'UWATERLOO';

export type Laundry =
  | 'IN_BUILDING'
  | 'IN_UNIT'
  | 'NONE';

export type ListingInput = {
  availableFrom: string;
  bathrooms: number;
  bedrooms: number;
  depositCents: number;
  description: string;
  furnished: boolean;
  laundry: Laundry;
  leaseMonths: number;
  neighbourhood: string;
  parking: boolean;
  petsAllowed: boolean;
  propertyKind: PropertyKind;
  rentCents: number;
  street: string;
  title: string;
  type: ListingType;
  utilitiesIncluded: boolean;
};

export type ListingStatus =
  | 'ARCHIVED'
  | 'DRAFT'
  | 'PUBLISHED';

export type ListingType =
  | 'ENTIRE_PLACE'
  | 'PRIVATE_ROOM';

export type PropertyKind =
  | 'APARTMENT'
  | 'BASEMENT'
  | 'CONDO'
  | 'HOUSE'
  | 'TOWNHOUSE';

export type Role =
  | 'LANDLORD'
  | 'TENANT';

export type SearchFiltersInput = {
  furnished?: boolean | null | undefined;
  inUnitLaundry?: boolean | null | undefined;
  leaseMonths?: number | null | undefined;
  maxBedrooms?: number | null | undefined;
  maxDistanceKm?: number | null | undefined;
  maxRentCents?: number | null | undefined;
  minBathrooms?: number | null | undefined;
  minBedrooms?: number | null | undefined;
  minRentCents?: number | null | undefined;
  moveInFrom?: string | null | undefined;
  moveInTo?: string | null | undefined;
  near?: LandmarkId | null | undefined;
  parking?: boolean | null | undefined;
  petsAllowed?: boolean | null | undefined;
  semanticQuery?: string | null | undefined;
  sort?: SearchSort | null | undefined;
  type?: ListingType | null | undefined;
  utilitiesIncluded?: boolean | null | undefined;
};

export type SearchSort =
  | 'DISTANCE'
  | 'NEWEST'
  | 'PRICE_ASC'
  | 'PRICE_DESC'
  | 'RELEVANCE';

export type ListingRowFragment = { id: string, title: string, type: ListingType, propertyKind: PropertyKind, bedrooms: number, bathrooms: number, rentCents: number, availableFrom: string, leaseMonths: number, furnished: boolean, utilitiesIncluded: boolean, laundry: Laundry, parking: boolean, petsAllowed: boolean, availability: Availability, neighbourhood: { id: string, name: string, city: string }, distances: Array<{ km: number, walkMinutes: number, landmark: { id: LandmarkId, shortName: string } }> };

export type ViewerFieldsFragment = { id: string, name: string, email: string, avatarUrl: string | null, role: Role | null, isDemo: boolean };

export type ViewerQueryVariables = Exact<{ [key: string]: never; }>;


export type ViewerQuery = { me: { id: string, name: string, email: string, avatarUrl: string | null, role: Role | null, isDemo: boolean } | null };

export type ChooseRoleMutationVariables = Exact<{
  role: Role;
}>;


export type ChooseRoleMutation = { chooseRole: { id: string, name: string, email: string, avatarUrl: string | null, role: Role | null, isDemo: boolean } };

export type SignOutMutationVariables = Exact<{ [key: string]: never; }>;


export type SignOutMutation = { signOut: boolean };

export type ReservationFieldsFragment = { id: string, status: BookingStatus, moveIn: string, moveOut: string, depositCents: number, holdExpiresAt: string, listing: { id: string, title: string }, tenant: { id: string, name: string } };

export type MyReservationsQueryVariables = Exact<{ [key: string]: never; }>;


export type MyReservationsQuery = { myBookings: Array<{ id: string, status: BookingStatus, moveIn: string, moveOut: string, depositCents: number, holdExpiresAt: string, listing: { id: string, title: string }, tenant: { id: string, name: string } }> };

export type ReceivedReservationsQueryVariables = Exact<{ [key: string]: never; }>;


export type ReceivedReservationsQuery = { landlordBookings: Array<{ id: string, status: BookingStatus, moveIn: string, moveOut: string, depositCents: number, holdExpiresAt: string, listing: { id: string, title: string }, tenant: { id: string, name: string } }> };

export type ReservationQueryVariables = Exact<{
  id: string;
}>;


export type ReservationQuery = { booking: { id: string, status: BookingStatus, moveIn: string, moveOut: string, depositCents: number, holdExpiresAt: string, listing: { id: string, title: string }, tenant: { id: string, name: string } } | null };

export type CancelReservationMutationVariables = Exact<{
  id: string;
}>;


export type CancelReservationMutation = { cancelBooking: { id: string, status: BookingStatus, moveIn: string, moveOut: string, depositCents: number, holdExpiresAt: string, listing: { id: string, title: string }, tenant: { id: string, name: string } } };

export type ReserveListingMutationVariables = Exact<{
  listingId: string;
}>;


export type ReserveListingMutation = { startCheckout: { url: string, booking: { id: string } } };

export type HomeNeighbourhoodsQueryVariables = Exact<{ [key: string]: never; }>;


export type HomeNeighbourhoodsQuery = { neighbourhoods: Array<{ id: string, name: string, city: string, distances: Array<{ km: number, walkMinutes: number, landmark: { id: LandmarkId } }> }> };

export type HomeListingsQueryVariables = Exact<{
  first: number;
  after?: string | null | undefined;
}>;


export type HomeListingsQuery = { listings: { edges: Array<{ cursor: string, node: { id: string, title: string, type: ListingType, propertyKind: PropertyKind, bedrooms: number, bathrooms: number, rentCents: number, availableFrom: string, leaseMonths: number, furnished: boolean, utilitiesIncluded: boolean, laundry: Laundry, parking: boolean, petsAllowed: boolean, availability: Availability, neighbourhood: { id: string, name: string, city: string }, distances: Array<{ km: number, walkMinutes: number, landmark: { id: LandmarkId, shortName: string } }> } }>, pageInfo: { hasNextPage: boolean, endCursor: string | null } } };

export type SearchRentalsQueryVariables = Exact<{
  query?: string | null | undefined;
  filters?: SearchFiltersInput | null | undefined;
}>;


export type SearchRentalsQuery = { search: { notice: string | null, filters: { minBedrooms: number | null, maxBedrooms: number | null, minBathrooms: number | null, minRentCents: number | null, maxRentCents: number | null, type: ListingType | null, near: LandmarkId | null, maxDistanceKm: number | null, furnished: boolean | null, petsAllowed: boolean | null, utilitiesIncluded: boolean | null, parking: boolean | null, inUnitLaundry: boolean | null, leaseMonths: number | null, moveInFrom: string | null, moveInTo: string | null, semanticQuery: string | null, sort: SearchSort | null }, hits: Array<{ listing: { id: string, title: string, type: ListingType, propertyKind: PropertyKind, bedrooms: number, bathrooms: number, rentCents: number, availableFrom: string, leaseMonths: number, furnished: boolean, utilitiesIncluded: boolean, laundry: Laundry, parking: boolean, petsAllowed: boolean, availability: Availability, neighbourhood: { id: string, name: string, city: string }, distances: Array<{ km: number, walkMinutes: number, landmark: { id: LandmarkId, shortName: string } }> } }> } };

export type LandlordListingFieldsFragment = { id: string, title: string, status: ListingStatus, availability: Availability, type: ListingType, propertyKind: PropertyKind, bedrooms: number, bathrooms: number, laundry: Laundry, rentCents: number, availableFrom: string, leaseMonths: number, neighbourhood: { id: string, name: string } };

export type LandlordListingsQueryVariables = Exact<{ [key: string]: never; }>;


export type LandlordListingsQuery = { myListings: Array<{ id: string, title: string, status: ListingStatus, availability: Availability, type: ListingType, propertyKind: PropertyKind, bedrooms: number, bathrooms: number, laundry: Laundry, rentCents: number, availableFrom: string, leaseMonths: number, neighbourhood: { id: string, name: string } }> };

export type SetListingStatusMutationVariables = Exact<{
  id: string;
  status: ListingStatus;
}>;


export type SetListingStatusMutation = { setListingStatus: { id: string, title: string, status: ListingStatus, availability: Availability, type: ListingType, propertyKind: PropertyKind, bedrooms: number, bathrooms: number, laundry: Laundry, rentCents: number, availableFrom: string, leaseMonths: number, neighbourhood: { id: string, name: string } } };

export type CreateListingMutationVariables = Exact<{
  input: ListingInput;
}>;


export type CreateListingMutation = { createListing: { id: string, title: string, status: ListingStatus, availability: Availability, type: ListingType, propertyKind: PropertyKind, bedrooms: number, bathrooms: number, laundry: Laundry, rentCents: number, availableFrom: string, leaseMonths: number, neighbourhood: { id: string, name: string } } };

export type UpdateListingMutationVariables = Exact<{
  id: string;
  input: ListingInput;
}>;


export type UpdateListingMutation = { updateListing: { id: string, title: string, status: ListingStatus, availability: Availability, type: ListingType, propertyKind: PropertyKind, bedrooms: number, bathrooms: number, laundry: Laundry, rentCents: number, availableFrom: string, leaseMonths: number, neighbourhood: { id: string, name: string } } };

export type ListingPageQueryVariables = Exact<{
  id: string;
}>;


export type ListingPageQuery = { listing: { id: string, title: string, description: string, type: ListingType, propertyKind: PropertyKind, bedrooms: number, bathrooms: number, rentCents: number, depositCents: number, availableFrom: string, leaseMonths: number, furnished: boolean, petsAllowed: boolean, utilitiesIncluded: boolean, parking: boolean, laundry: Laundry, street: string, status: ListingStatus, availability: Availability, isMine: boolean, publishedAt: string | null, neighbourhood: { id: string, name: string, city: string }, location: { lat: number, lng: number }, distances: Array<{ km: number, walkMinutes: number, landmark: { id: LandmarkId, name: string } }>, landlord: { id: string, name: string, avatarUrl: string | null } } | null };

export type SignInOptionsQueryVariables = Exact<{ [key: string]: never; }>;


export type SignInOptionsQuery = { signInOptions: { google: boolean, devLogin: boolean } };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}
export const ListingRowFragmentDoc = new TypedDocumentString(`
    fragment ListingRow on Listing {
  id
  title
  type
  propertyKind
  bedrooms
  bathrooms
  rentCents
  availableFrom
  leaseMonths
  furnished
  utilitiesIncluded
  laundry
  parking
  petsAllowed
  availability
  neighbourhood {
    id
    name
    city
  }
  distances {
    km
    walkMinutes
    landmark {
      id
      shortName
    }
  }
}
    `, {"fragmentName":"ListingRow"}) as unknown as TypedDocumentString<ListingRowFragment, unknown>;
export const ViewerFieldsFragmentDoc = new TypedDocumentString(`
    fragment ViewerFields on Viewer {
  id
  name
  email
  avatarUrl
  role
  isDemo
}
    `, {"fragmentName":"ViewerFields"}) as unknown as TypedDocumentString<ViewerFieldsFragment, unknown>;
export const ReservationFieldsFragmentDoc = new TypedDocumentString(`
    fragment ReservationFields on Booking {
  id
  status
  moveIn
  moveOut
  depositCents
  holdExpiresAt
  listing {
    id
    title
  }
  tenant {
    id
    name
  }
}
    `, {"fragmentName":"ReservationFields"}) as unknown as TypedDocumentString<ReservationFieldsFragment, unknown>;
export const LandlordListingFieldsFragmentDoc = new TypedDocumentString(`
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
    `, {"fragmentName":"LandlordListingFields"}) as unknown as TypedDocumentString<LandlordListingFieldsFragment, unknown>;
export const ViewerDocument = new TypedDocumentString(`
    query Viewer {
  me {
    ...ViewerFields
  }
}
    fragment ViewerFields on Viewer {
  id
  name
  email
  avatarUrl
  role
  isDemo
}`) as unknown as TypedDocumentString<ViewerQuery, ViewerQueryVariables>;
export const ChooseRoleDocument = new TypedDocumentString(`
    mutation ChooseRole($role: Role!) {
  chooseRole(role: $role) {
    ...ViewerFields
  }
}
    fragment ViewerFields on Viewer {
  id
  name
  email
  avatarUrl
  role
  isDemo
}`) as unknown as TypedDocumentString<ChooseRoleMutation, ChooseRoleMutationVariables>;
export const SignOutDocument = new TypedDocumentString(`
    mutation SignOut {
  signOut
}
    `) as unknown as TypedDocumentString<SignOutMutation, SignOutMutationVariables>;
export const MyReservationsDocument = new TypedDocumentString(`
    query MyReservations {
  myBookings {
    ...ReservationFields
  }
}
    fragment ReservationFields on Booking {
  id
  status
  moveIn
  moveOut
  depositCents
  holdExpiresAt
  listing {
    id
    title
  }
  tenant {
    id
    name
  }
}`) as unknown as TypedDocumentString<MyReservationsQuery, MyReservationsQueryVariables>;
export const ReceivedReservationsDocument = new TypedDocumentString(`
    query ReceivedReservations {
  landlordBookings {
    ...ReservationFields
  }
}
    fragment ReservationFields on Booking {
  id
  status
  moveIn
  moveOut
  depositCents
  holdExpiresAt
  listing {
    id
    title
  }
  tenant {
    id
    name
  }
}`) as unknown as TypedDocumentString<ReceivedReservationsQuery, ReceivedReservationsQueryVariables>;
export const ReservationDocument = new TypedDocumentString(`
    query Reservation($id: ID!) {
  booking(id: $id) {
    ...ReservationFields
  }
}
    fragment ReservationFields on Booking {
  id
  status
  moveIn
  moveOut
  depositCents
  holdExpiresAt
  listing {
    id
    title
  }
  tenant {
    id
    name
  }
}`) as unknown as TypedDocumentString<ReservationQuery, ReservationQueryVariables>;
export const CancelReservationDocument = new TypedDocumentString(`
    mutation CancelReservation($id: ID!) {
  cancelBooking(id: $id) {
    ...ReservationFields
  }
}
    fragment ReservationFields on Booking {
  id
  status
  moveIn
  moveOut
  depositCents
  holdExpiresAt
  listing {
    id
    title
  }
  tenant {
    id
    name
  }
}`) as unknown as TypedDocumentString<CancelReservationMutation, CancelReservationMutationVariables>;
export const ReserveListingDocument = new TypedDocumentString(`
    mutation ReserveListing($listingId: ID!) {
  startCheckout(listingId: $listingId) {
    url
    booking {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<ReserveListingMutation, ReserveListingMutationVariables>;
export const HomeNeighbourhoodsDocument = new TypedDocumentString(`
    query HomeNeighbourhoods {
  neighbourhoods {
    id
    name
    city
    distances {
      km
      walkMinutes
      landmark {
        id
      }
    }
  }
}
    `) as unknown as TypedDocumentString<HomeNeighbourhoodsQuery, HomeNeighbourhoodsQueryVariables>;
export const HomeListingsDocument = new TypedDocumentString(`
    query HomeListings($first: Int!, $after: String) {
  listings(first: $first, after: $after, filters: {sort: NEWEST}) {
    edges {
      cursor
      node {
        ...ListingRow
      }
    }
    pageInfo {
      hasNextPage
      endCursor
    }
  }
}
    fragment ListingRow on Listing {
  id
  title
  type
  propertyKind
  bedrooms
  bathrooms
  rentCents
  availableFrom
  leaseMonths
  furnished
  utilitiesIncluded
  laundry
  parking
  petsAllowed
  availability
  neighbourhood {
    id
    name
    city
  }
  distances {
    km
    walkMinutes
    landmark {
      id
      shortName
    }
  }
}`) as unknown as TypedDocumentString<HomeListingsQuery, HomeListingsQueryVariables>;
export const SearchRentalsDocument = new TypedDocumentString(`
    query SearchRentals($query: String, $filters: SearchFiltersInput) {
  search(query: $query, filters: $filters) {
    notice
    filters {
      minBedrooms
      maxBedrooms
      minBathrooms
      minRentCents
      maxRentCents
      type
      near
      maxDistanceKm
      furnished
      petsAllowed
      utilitiesIncluded
      parking
      inUnitLaundry
      leaseMonths
      moveInFrom
      moveInTo
      semanticQuery
      sort
    }
    hits {
      listing {
        ...ListingRow
      }
    }
  }
}
    fragment ListingRow on Listing {
  id
  title
  type
  propertyKind
  bedrooms
  bathrooms
  rentCents
  availableFrom
  leaseMonths
  furnished
  utilitiesIncluded
  laundry
  parking
  petsAllowed
  availability
  neighbourhood {
    id
    name
    city
  }
  distances {
    km
    walkMinutes
    landmark {
      id
      shortName
    }
  }
}`) as unknown as TypedDocumentString<SearchRentalsQuery, SearchRentalsQueryVariables>;
export const LandlordListingsDocument = new TypedDocumentString(`
    query LandlordListings {
  myListings {
    ...LandlordListingFields
  }
}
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
}`) as unknown as TypedDocumentString<LandlordListingsQuery, LandlordListingsQueryVariables>;
export const SetListingStatusDocument = new TypedDocumentString(`
    mutation SetListingStatus($id: ID!, $status: ListingStatus!) {
  setListingStatus(id: $id, status: $status) {
    ...LandlordListingFields
  }
}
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
}`) as unknown as TypedDocumentString<SetListingStatusMutation, SetListingStatusMutationVariables>;
export const CreateListingDocument = new TypedDocumentString(`
    mutation CreateListing($input: ListingInput!) {
  createListing(input: $input) {
    ...LandlordListingFields
  }
}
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
}`) as unknown as TypedDocumentString<CreateListingMutation, CreateListingMutationVariables>;
export const UpdateListingDocument = new TypedDocumentString(`
    mutation UpdateListing($id: ID!, $input: ListingInput!) {
  updateListing(id: $id, input: $input) {
    ...LandlordListingFields
  }
}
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
}`) as unknown as TypedDocumentString<UpdateListingMutation, UpdateListingMutationVariables>;
export const ListingPageDocument = new TypedDocumentString(`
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
    `) as unknown as TypedDocumentString<ListingPageQuery, ListingPageQueryVariables>;
export const SignInOptionsDocument = new TypedDocumentString(`
    query SignInOptions {
  signInOptions {
    google
    devLogin
  }
}
    `) as unknown as TypedDocumentString<SignInOptionsQuery, SignInOptionsQueryVariables>;