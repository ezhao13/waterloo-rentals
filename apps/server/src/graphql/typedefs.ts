/**
 * The API contract (SDL-first). codegen.ts reads this file to generate resolver
 * types for the server, typed documents for the web app, and the printed
 * apps/server/schema.graphql that is committed for review.
 *
 * Every Query and Mutation field must carry @public or @auth
 * (enforced by directives.test.ts).
 */
export const typeDefs = /* GraphQL */ `
  """
  Requires a signed-in user. With \`requires\`, the user must also hold one of the roles.
  """
  directive @auth(requires: [Role!]) on FIELD_DEFINITION

  "Readable without signing in."
  directive @public on FIELD_DEFINITION

  "Calendar date, YYYY-MM-DD (no time zone)."
  scalar Date

  "Instant in time, ISO-8601 with offset."
  scalar DateTime

  enum Role {
    TENANT
    LANDLORD
  }

  enum ListingType {
    ENTIRE_PLACE
    PRIVATE_ROOM
  }

  enum PropertyKind {
    APARTMENT
    HOUSE
    TOWNHOUSE
    CONDO
    BASEMENT
  }

  enum Laundry {
    IN_UNIT
    IN_BUILDING
    NONE
  }

  enum ListingStatus {
    DRAFT
    PUBLISHED
    ARCHIVED
  }

  "Derived from bookings that overlap the listing's lease term."
  enum Availability {
    AVAILABLE
    "A tenant is paying the deposit right now."
    ON_HOLD
    RESERVED
  }

  enum BookingStatus {
    PENDING_PAYMENT
    CONFIRMED
    EXPIRED
    CANCELLED
    REFUNDED
  }

  enum SearchSort {
    RELEVANCE
    PRICE_ASC
    PRICE_DESC
    DISTANCE
    NEWEST
  }

  enum SearchMode {
    "Filters were extracted from the query by the model and results ranked by semantic similarity."
    AI
    "The model was unavailable or skipped; filters came from the form and keywords."
    KEYWORD
  }

  enum LandmarkId {
    UWATERLOO
    LAURIER
    UPTOWN_WATERLOO
    DOWNTOWN_KITCHENER
    CONESTOGA_DOON
  }

  "The signed-in user. The only type that exposes an email address."
  type Viewer {
    id: ID!
    name: String!
    email: String!
    avatarUrl: String
    "Null until the user picks tenant or landlord."
    role: Role
    "Created by the passwordless demo sign-in (local and E2E only)."
    isDemo: Boolean!
  }

  "Which ways of signing in this deployment offers."
  type SignInOptions {
    "Google OAuth is configured."
    google: Boolean!
    "Passwordless demo sign-in. Local development and E2E tests only; never in production."
    devLogin: Boolean!
  }

  "Public view of a listing's owner."
  type Landlord {
    id: ID!
    name: String!
    avatarUrl: String
  }

  type GeoPoint {
    lat: Float!
    lng: Float!
  }

  type Neighbourhood {
    id: ID!
    name: String!
    city: String!
    centre: GeoPoint!
    "From the neighbourhood's centre to each landmark, nearest first."
    distances: [LandmarkDistance!]!
  }

  type LandmarkInfo {
    id: LandmarkId!
    name: String!
    shortName: String!
    location: GeoPoint!
  }

  type LandmarkDistance {
    landmark: LandmarkInfo!
    "Straight-line distance."
    km: Float!
    walkMinutes: Int!
  }

  type Listing {
    id: ID!
    title: String!
    description: String!
    type: ListingType!
    propertyKind: PropertyKind!
    "0 means studio. For a private room, the bedroom count of the whole unit."
    bedrooms: Int!
    bathrooms: Float!
    rentCents: Int!
    depositCents: Int!
    "First day of the lease term."
    availableFrom: Date!
    leaseMonths: Int!
    "Day after the lease term ends (exclusive)."
    availableUntil: Date!
    furnished: Boolean!
    petsAllowed: Boolean!
    utilitiesIncluded: Boolean!
    parking: Boolean!
    laundry: Laundry!
    neighbourhood: Neighbourhood!
    "Approximate street, never a unit address."
    street: String!
    "Approximate point inside the neighbourhood."
    location: GeoPoint!
    distances: [LandmarkDistance!]!
    status: ListingStatus!
    availability: Availability!
    landlord: Landlord!
    "True when the signed-in user owns this listing."
    isMine: Boolean!
    publishedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type PageInfo {
    hasNextPage: Boolean!
    endCursor: String
  }

  type ListingEdge {
    cursor: String!
    node: Listing!
  }

  type ListingConnection {
    edges: [ListingEdge!]!
    pageInfo: PageInfo!
  }

  input SearchFiltersInput {
    minBedrooms: Int
    maxBedrooms: Int
    minBathrooms: Float
    minRentCents: Int
    maxRentCents: Int
    type: ListingType
    near: LandmarkId
    maxDistanceKm: Float
    furnished: Boolean
    petsAllowed: Boolean
    utilitiesIncluded: Boolean
    parking: Boolean
    inUnitLaundry: Boolean
    leaseMonths: Int
    moveInFrom: Date
    moveInTo: Date
    semanticQuery: String
    sort: SearchSort
  }

  "The filters the server actually ran. Null fields were not constrained."
  type SearchFilters {
    minBedrooms: Int
    maxBedrooms: Int
    minBathrooms: Float
    minRentCents: Int
    maxRentCents: Int
    type: ListingType
    near: LandmarkId
    maxDistanceKm: Float
    furnished: Boolean
    petsAllowed: Boolean
    utilitiesIncluded: Boolean
    parking: Boolean
    inUnitLaundry: Boolean
    leaseMonths: Int
    moveInFrom: Date
    moveInTo: Date
    semanticQuery: String
    sort: SearchSort
  }

  type SearchHit {
    listing: Listing!
    "Cosine similarity to the semantic part of the query (AI mode only)."
    similarity: Float
    "Distance to the landmark in the filters, when there is one."
    distanceKm: Float
  }

  type SearchResult {
    mode: SearchMode!
    filters: SearchFilters!
    hits: [SearchHit!]!
    "Shown to the user, e.g. why search fell back to keyword mode."
    notice: String
    cached: Boolean!
    tookMs: Int!
  }

  input ListingInput {
    title: String!
    description: String!
    type: ListingType!
    propertyKind: PropertyKind!
    bedrooms: Int!
    bathrooms: Float!
    rentCents: Int!
    depositCents: Int!
    availableFrom: Date!
    leaseMonths: Int!
    furnished: Boolean!
    petsAllowed: Boolean!
    utilitiesIncluded: Boolean!
    parking: Boolean!
    laundry: Laundry!
    neighbourhood: ID!
    street: String!
  }

  "What a landlord or tenant sees about the other party of a booking."
  type BookingParty {
    id: ID!
    name: String!
  }

  type Booking {
    id: ID!
    listing: Listing!
    tenant: BookingParty!
    moveIn: Date!
    "Exclusive."
    moveOut: Date!
    status: BookingStatus!
    depositCents: Int!
    currency: String!
    holdExpiresAt: DateTime!
    confirmedAt: DateTime
    cancelledAt: DateTime
    refundedAt: DateTime
    createdAt: DateTime!
  }

  type CheckoutSession {
    booking: Booking!
    "Stripe-hosted Checkout page (test mode)."
    url: String!
  }

  type Query {
    me: Viewer @public
    signInOptions: SignInOptions! @public
    landmarks: [LandmarkInfo!]! @public
    neighbourhoods: [Neighbourhood!]! @public
    "Published listings for everyone; drafts and archived listings for their owner."
    listing(id: ID!): Listing @public
    listings(filters: SearchFiltersInput, first: Int, after: String): ListingConnection! @public
    """
    Natural-language search. With \`query\`, the model turns it into filters (rate limited);
    with only \`filters\` (e.g. after the user removes a token), no model call is made.
    """
    search(query: String, filters: SearchFiltersInput): SearchResult! @public
    myListings: [Listing!]! @auth(requires: [LANDLORD])
    "Bookings on the signed-in landlord's listings, optionally for one listing."
    landlordBookings(listingId: ID): [Booking!]! @auth(requires: [LANDLORD])
    myBookings: [Booking!]! @auth(requires: [TENANT])
    "Visible to the booking's tenant and to the listing's landlord."
    booking(id: ID!): Booking @auth
  }

  type Mutation {
    """
    Sets the signed-in user's role: chosen after the first sign-in, and switchable later from
    the account page. Takes effect on the next request.
    """
    chooseRole(role: Role!): Viewer! @auth
    createListing(input: ListingInput!): Listing! @auth(requires: [LANDLORD])
    updateListing(id: ID!, input: ListingInput!): Listing! @auth(requires: [LANDLORD])
    setListingStatus(id: ID!, status: ListingStatus!): Listing! @auth(requires: [LANDLORD])
    "Places a hold on the listing's term and returns a Stripe Checkout URL for the deposit."
    startCheckout(listingId: ID!): CheckoutSession! @auth(requires: [TENANT])
    "Cancels a booking that is still waiting for payment."
    cancelBooking(id: ID!): Booking! @auth(requires: [TENANT])
    signOut: Boolean! @auth
  }
`;
