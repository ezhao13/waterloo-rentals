/* eslint-disable */
import * as types from './graphql';



/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
    "\n  fragment ListingRow on Listing {\n    id\n    title\n    type\n    propertyKind\n    bedrooms\n    bathrooms\n    rentCents\n    availableFrom\n    leaseMonths\n    furnished\n    utilitiesIncluded\n    laundry\n    parking\n    petsAllowed\n    availability\n    neighbourhood {\n      id\n      name\n      city\n    }\n    distances {\n      km\n      walkMinutes\n      landmark {\n        id\n        shortName\n      }\n    }\n  }\n": typeof types.ListingRowFragmentDoc,
    "\n  fragment ViewerFields on Viewer {\n    id\n    name\n    email\n    avatarUrl\n    role\n    isDemo\n  }\n": typeof types.ViewerFieldsFragmentDoc,
    "\n  query Viewer {\n    me {\n      ...ViewerFields\n    }\n  }\n": typeof types.ViewerDocument,
    "\n  mutation ChooseRole($role: Role!) {\n    chooseRole(role: $role) {\n      ...ViewerFields\n    }\n  }\n": typeof types.ChooseRoleDocument,
    "\n  mutation SignOut {\n    signOut\n  }\n": typeof types.SignOutDocument,
    "\n  fragment ReservationFields on Booking {\n    id\n    status\n    moveIn\n    moveOut\n    depositCents\n    holdExpiresAt\n    listing {\n      id\n      title\n    }\n    tenant {\n      id\n      name\n    }\n  }\n": typeof types.ReservationFieldsFragmentDoc,
    "\n  query MyReservations {\n    myBookings {\n      ...ReservationFields\n    }\n  }\n": typeof types.MyReservationsDocument,
    "\n  query ReceivedReservations {\n    landlordBookings {\n      ...ReservationFields\n    }\n  }\n": typeof types.ReceivedReservationsDocument,
    "\n  query Reservation($id: ID!) {\n    booking(id: $id) {\n      ...ReservationFields\n    }\n  }\n": typeof types.ReservationDocument,
    "\n  mutation CancelReservation($id: ID!) {\n    cancelBooking(id: $id) {\n      ...ReservationFields\n    }\n  }\n": typeof types.CancelReservationDocument,
    "\n  mutation ReserveListing($listingId: ID!) {\n    startCheckout(listingId: $listingId) {\n      url\n      booking {\n        id\n      }\n    }\n  }\n": typeof types.ReserveListingDocument,
    "\n  query HomeNeighbourhoods {\n    neighbourhoods {\n      id\n      name\n      city\n      distances {\n        km\n        walkMinutes\n        landmark {\n          id\n        }\n      }\n    }\n  }\n": typeof types.HomeNeighbourhoodsDocument,
    "\n  query HomeListings($first: Int!, $after: String) {\n    listings(first: $first, after: $after, filters: { sort: NEWEST }) {\n      edges {\n        cursor\n        node {\n          ...ListingRow\n        }\n      }\n      pageInfo {\n        hasNextPage\n        endCursor\n      }\n    }\n  }\n": typeof types.HomeListingsDocument,
    "\n  query SearchRentals($query: String, $filters: SearchFiltersInput) {\n    search(query: $query, filters: $filters) {\n      notice\n      filters {\n        minBedrooms\n        maxBedrooms\n        minBathrooms\n        minRentCents\n        maxRentCents\n        type\n        near\n        maxDistanceKm\n        furnished\n        petsAllowed\n        utilitiesIncluded\n        parking\n        inUnitLaundry\n        leaseMonths\n        moveInFrom\n        moveInTo\n        semanticQuery\n        sort\n      }\n      hits {\n        listing {\n          ...ListingRow\n        }\n      }\n    }\n  }\n": typeof types.SearchRentalsDocument,
    "\n  fragment LandlordListingFields on Listing {\n    id\n    title\n    status\n    availability\n    type\n    propertyKind\n    bedrooms\n    bathrooms\n    laundry\n    rentCents\n    availableFrom\n    leaseMonths\n    neighbourhood {\n      id\n      name\n    }\n  }\n": typeof types.LandlordListingFieldsFragmentDoc,
    "\n  query LandlordListings {\n    myListings {\n      ...LandlordListingFields\n    }\n  }\n": typeof types.LandlordListingsDocument,
    "\n  mutation SetListingStatus($id: ID!, $status: ListingStatus!) {\n    setListingStatus(id: $id, status: $status) {\n      ...LandlordListingFields\n    }\n  }\n": typeof types.SetListingStatusDocument,
    "\n  mutation CreateListing($input: ListingInput!) {\n    createListing(input: $input) {\n      ...LandlordListingFields\n    }\n  }\n": typeof types.CreateListingDocument,
    "\n  mutation UpdateListing($id: ID!, $input: ListingInput!) {\n    updateListing(id: $id, input: $input) {\n      ...LandlordListingFields\n    }\n  }\n": typeof types.UpdateListingDocument,
    "\n  query ListingPage($id: ID!) {\n    listing(id: $id) {\n      id\n      title\n      description\n      type\n      propertyKind\n      bedrooms\n      bathrooms\n      rentCents\n      depositCents\n      availableFrom\n      leaseMonths\n      furnished\n      petsAllowed\n      utilitiesIncluded\n      parking\n      laundry\n      neighbourhood {\n        id\n        name\n        city\n      }\n      street\n      location {\n        lat\n        lng\n      }\n      distances {\n        km\n        walkMinutes\n        landmark {\n          id\n          name\n        }\n      }\n      status\n      availability\n      landlord {\n        id\n        name\n        avatarUrl\n      }\n      isMine\n      publishedAt\n    }\n  }\n": typeof types.ListingPageDocument,
    "\n  query SignInOptions {\n    signInOptions {\n      google\n      devLogin\n    }\n  }\n": typeof types.SignInOptionsDocument,
};
const documents: Documents = {
    "\n  fragment ListingRow on Listing {\n    id\n    title\n    type\n    propertyKind\n    bedrooms\n    bathrooms\n    rentCents\n    availableFrom\n    leaseMonths\n    furnished\n    utilitiesIncluded\n    laundry\n    parking\n    petsAllowed\n    availability\n    neighbourhood {\n      id\n      name\n      city\n    }\n    distances {\n      km\n      walkMinutes\n      landmark {\n        id\n        shortName\n      }\n    }\n  }\n": types.ListingRowFragmentDoc,
    "\n  fragment ViewerFields on Viewer {\n    id\n    name\n    email\n    avatarUrl\n    role\n    isDemo\n  }\n": types.ViewerFieldsFragmentDoc,
    "\n  query Viewer {\n    me {\n      ...ViewerFields\n    }\n  }\n": types.ViewerDocument,
    "\n  mutation ChooseRole($role: Role!) {\n    chooseRole(role: $role) {\n      ...ViewerFields\n    }\n  }\n": types.ChooseRoleDocument,
    "\n  mutation SignOut {\n    signOut\n  }\n": types.SignOutDocument,
    "\n  fragment ReservationFields on Booking {\n    id\n    status\n    moveIn\n    moveOut\n    depositCents\n    holdExpiresAt\n    listing {\n      id\n      title\n    }\n    tenant {\n      id\n      name\n    }\n  }\n": types.ReservationFieldsFragmentDoc,
    "\n  query MyReservations {\n    myBookings {\n      ...ReservationFields\n    }\n  }\n": types.MyReservationsDocument,
    "\n  query ReceivedReservations {\n    landlordBookings {\n      ...ReservationFields\n    }\n  }\n": types.ReceivedReservationsDocument,
    "\n  query Reservation($id: ID!) {\n    booking(id: $id) {\n      ...ReservationFields\n    }\n  }\n": types.ReservationDocument,
    "\n  mutation CancelReservation($id: ID!) {\n    cancelBooking(id: $id) {\n      ...ReservationFields\n    }\n  }\n": types.CancelReservationDocument,
    "\n  mutation ReserveListing($listingId: ID!) {\n    startCheckout(listingId: $listingId) {\n      url\n      booking {\n        id\n      }\n    }\n  }\n": types.ReserveListingDocument,
    "\n  query HomeNeighbourhoods {\n    neighbourhoods {\n      id\n      name\n      city\n      distances {\n        km\n        walkMinutes\n        landmark {\n          id\n        }\n      }\n    }\n  }\n": types.HomeNeighbourhoodsDocument,
    "\n  query HomeListings($first: Int!, $after: String) {\n    listings(first: $first, after: $after, filters: { sort: NEWEST }) {\n      edges {\n        cursor\n        node {\n          ...ListingRow\n        }\n      }\n      pageInfo {\n        hasNextPage\n        endCursor\n      }\n    }\n  }\n": types.HomeListingsDocument,
    "\n  query SearchRentals($query: String, $filters: SearchFiltersInput) {\n    search(query: $query, filters: $filters) {\n      notice\n      filters {\n        minBedrooms\n        maxBedrooms\n        minBathrooms\n        minRentCents\n        maxRentCents\n        type\n        near\n        maxDistanceKm\n        furnished\n        petsAllowed\n        utilitiesIncluded\n        parking\n        inUnitLaundry\n        leaseMonths\n        moveInFrom\n        moveInTo\n        semanticQuery\n        sort\n      }\n      hits {\n        listing {\n          ...ListingRow\n        }\n      }\n    }\n  }\n": types.SearchRentalsDocument,
    "\n  fragment LandlordListingFields on Listing {\n    id\n    title\n    status\n    availability\n    type\n    propertyKind\n    bedrooms\n    bathrooms\n    laundry\n    rentCents\n    availableFrom\n    leaseMonths\n    neighbourhood {\n      id\n      name\n    }\n  }\n": types.LandlordListingFieldsFragmentDoc,
    "\n  query LandlordListings {\n    myListings {\n      ...LandlordListingFields\n    }\n  }\n": types.LandlordListingsDocument,
    "\n  mutation SetListingStatus($id: ID!, $status: ListingStatus!) {\n    setListingStatus(id: $id, status: $status) {\n      ...LandlordListingFields\n    }\n  }\n": types.SetListingStatusDocument,
    "\n  mutation CreateListing($input: ListingInput!) {\n    createListing(input: $input) {\n      ...LandlordListingFields\n    }\n  }\n": types.CreateListingDocument,
    "\n  mutation UpdateListing($id: ID!, $input: ListingInput!) {\n    updateListing(id: $id, input: $input) {\n      ...LandlordListingFields\n    }\n  }\n": types.UpdateListingDocument,
    "\n  query ListingPage($id: ID!) {\n    listing(id: $id) {\n      id\n      title\n      description\n      type\n      propertyKind\n      bedrooms\n      bathrooms\n      rentCents\n      depositCents\n      availableFrom\n      leaseMonths\n      furnished\n      petsAllowed\n      utilitiesIncluded\n      parking\n      laundry\n      neighbourhood {\n        id\n        name\n        city\n      }\n      street\n      location {\n        lat\n        lng\n      }\n      distances {\n        km\n        walkMinutes\n        landmark {\n          id\n          name\n        }\n      }\n      status\n      availability\n      landlord {\n        id\n        name\n        avatarUrl\n      }\n      isMine\n      publishedAt\n    }\n  }\n": types.ListingPageDocument,
    "\n  query SignInOptions {\n    signInOptions {\n      google\n      devLogin\n    }\n  }\n": types.SignInOptionsDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ListingRow on Listing {\n    id\n    title\n    type\n    propertyKind\n    bedrooms\n    bathrooms\n    rentCents\n    availableFrom\n    leaseMonths\n    furnished\n    utilitiesIncluded\n    laundry\n    parking\n    petsAllowed\n    availability\n    neighbourhood {\n      id\n      name\n      city\n    }\n    distances {\n      km\n      walkMinutes\n      landmark {\n        id\n        shortName\n      }\n    }\n  }\n"): typeof import('./graphql').ListingRowFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ViewerFields on Viewer {\n    id\n    name\n    email\n    avatarUrl\n    role\n    isDemo\n  }\n"): typeof import('./graphql').ViewerFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Viewer {\n    me {\n      ...ViewerFields\n    }\n  }\n"): typeof import('./graphql').ViewerDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ChooseRole($role: Role!) {\n    chooseRole(role: $role) {\n      ...ViewerFields\n    }\n  }\n"): typeof import('./graphql').ChooseRoleDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SignOut {\n    signOut\n  }\n"): typeof import('./graphql').SignOutDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ReservationFields on Booking {\n    id\n    status\n    moveIn\n    moveOut\n    depositCents\n    holdExpiresAt\n    listing {\n      id\n      title\n    }\n    tenant {\n      id\n      name\n    }\n  }\n"): typeof import('./graphql').ReservationFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query MyReservations {\n    myBookings {\n      ...ReservationFields\n    }\n  }\n"): typeof import('./graphql').MyReservationsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query ReceivedReservations {\n    landlordBookings {\n      ...ReservationFields\n    }\n  }\n"): typeof import('./graphql').ReceivedReservationsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Reservation($id: ID!) {\n    booking(id: $id) {\n      ...ReservationFields\n    }\n  }\n"): typeof import('./graphql').ReservationDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CancelReservation($id: ID!) {\n    cancelBooking(id: $id) {\n      ...ReservationFields\n    }\n  }\n"): typeof import('./graphql').CancelReservationDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ReserveListing($listingId: ID!) {\n    startCheckout(listingId: $listingId) {\n      url\n      booking {\n        id\n      }\n    }\n  }\n"): typeof import('./graphql').ReserveListingDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query HomeNeighbourhoods {\n    neighbourhoods {\n      id\n      name\n      city\n      distances {\n        km\n        walkMinutes\n        landmark {\n          id\n        }\n      }\n    }\n  }\n"): typeof import('./graphql').HomeNeighbourhoodsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query HomeListings($first: Int!, $after: String) {\n    listings(first: $first, after: $after, filters: { sort: NEWEST }) {\n      edges {\n        cursor\n        node {\n          ...ListingRow\n        }\n      }\n      pageInfo {\n        hasNextPage\n        endCursor\n      }\n    }\n  }\n"): typeof import('./graphql').HomeListingsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query SearchRentals($query: String, $filters: SearchFiltersInput) {\n    search(query: $query, filters: $filters) {\n      notice\n      filters {\n        minBedrooms\n        maxBedrooms\n        minBathrooms\n        minRentCents\n        maxRentCents\n        type\n        near\n        maxDistanceKm\n        furnished\n        petsAllowed\n        utilitiesIncluded\n        parking\n        inUnitLaundry\n        leaseMonths\n        moveInFrom\n        moveInTo\n        semanticQuery\n        sort\n      }\n      hits {\n        listing {\n          ...ListingRow\n        }\n      }\n    }\n  }\n"): typeof import('./graphql').SearchRentalsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment LandlordListingFields on Listing {\n    id\n    title\n    status\n    availability\n    type\n    propertyKind\n    bedrooms\n    bathrooms\n    laundry\n    rentCents\n    availableFrom\n    leaseMonths\n    neighbourhood {\n      id\n      name\n    }\n  }\n"): typeof import('./graphql').LandlordListingFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query LandlordListings {\n    myListings {\n      ...LandlordListingFields\n    }\n  }\n"): typeof import('./graphql').LandlordListingsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation SetListingStatus($id: ID!, $status: ListingStatus!) {\n    setListingStatus(id: $id, status: $status) {\n      ...LandlordListingFields\n    }\n  }\n"): typeof import('./graphql').SetListingStatusDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CreateListing($input: ListingInput!) {\n    createListing(input: $input) {\n      ...LandlordListingFields\n    }\n  }\n"): typeof import('./graphql').CreateListingDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation UpdateListing($id: ID!, $input: ListingInput!) {\n    updateListing(id: $id, input: $input) {\n      ...LandlordListingFields\n    }\n  }\n"): typeof import('./graphql').UpdateListingDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query ListingPage($id: ID!) {\n    listing(id: $id) {\n      id\n      title\n      description\n      type\n      propertyKind\n      bedrooms\n      bathrooms\n      rentCents\n      depositCents\n      availableFrom\n      leaseMonths\n      furnished\n      petsAllowed\n      utilitiesIncluded\n      parking\n      laundry\n      neighbourhood {\n        id\n        name\n        city\n      }\n      street\n      location {\n        lat\n        lng\n      }\n      distances {\n        km\n        walkMinutes\n        landmark {\n          id\n          name\n        }\n      }\n      status\n      availability\n      landlord {\n        id\n        name\n        avatarUrl\n      }\n      isMine\n      publishedAt\n    }\n  }\n"): typeof import('./graphql').ListingPageDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query SignInOptions {\n    signInOptions {\n      google\n      devLogin\n    }\n  }\n"): typeof import('./graphql').SignInOptionsDocument;


export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}
