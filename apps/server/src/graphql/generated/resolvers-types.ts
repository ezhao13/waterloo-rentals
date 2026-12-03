import type { GraphQLResolveInfo, GraphQLScalarType, GraphQLScalarTypeConfig } from 'graphql';
import type { UserRow, BookingRow } from '../../db/types.js';
import type { LandlordParent, ListingParent } from '../../modules/listings/types.js';
import type { Landmark as LandmarkRecord, Neighbourhood as NeighbourhoodRecord } from '@wr/shared';
import type { SearchHitParent, SearchResultParent } from '../../modules/search/types.js';
import type { CheckoutSessionParent } from '../../modules/bookings/types.js';
import type { GraphQLContext } from '../context.js';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Omit<T, K extends keyof T> = Pick<T, Exclude<keyof T, K>>;
export type RequireFields<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  /** Calendar date, YYYY-MM-DD (no time zone). */
  Date: { input: string; output: string; }
  /** Instant in time, ISO-8601 with offset. */
  DateTime: { input: Date; output: Date | string; }
};

/** Derived from bookings that overlap the listing's lease term. */
export type Availability =
  | 'AVAILABLE'
  /** A tenant is paying the deposit right now. */
  | 'ON_HOLD'
  | 'RESERVED';

export type Booking = {
  __typename?: 'Booking';
  cancelledAt: Maybe<Scalars['DateTime']['output']>;
  confirmedAt: Maybe<Scalars['DateTime']['output']>;
  createdAt: Scalars['DateTime']['output'];
  currency: Scalars['String']['output'];
  depositCents: Scalars['Int']['output'];
  holdExpiresAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  listing: Listing;
  moveIn: Scalars['Date']['output'];
  /** Exclusive. */
  moveOut: Scalars['Date']['output'];
  refundedAt: Maybe<Scalars['DateTime']['output']>;
  status: BookingStatus;
  tenant: BookingParty;
};

/** What a landlord or tenant sees about the other party of a booking. */
export type BookingParty = {
  __typename?: 'BookingParty';
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type BookingStatus =
  | 'CANCELLED'
  | 'CONFIRMED'
  | 'EXPIRED'
  | 'PENDING_PAYMENT'
  | 'REFUNDED';

export type CheckoutSession = {
  __typename?: 'CheckoutSession';
  booking: Booking;
  /** Stripe-hosted Checkout page (test mode). */
  url: Scalars['String']['output'];
};

export type GeoPoint = {
  __typename?: 'GeoPoint';
  lat: Scalars['Float']['output'];
  lng: Scalars['Float']['output'];
};

/** Public view of a listing's owner. */
export type Landlord = {
  __typename?: 'Landlord';
  avatarUrl: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type LandmarkDistance = {
  __typename?: 'LandmarkDistance';
  /** Straight-line distance. */
  km: Scalars['Float']['output'];
  landmark: LandmarkInfo;
  walkMinutes: Scalars['Int']['output'];
};

export type LandmarkId =
  | 'CONESTOGA_DOON'
  | 'DOWNTOWN_KITCHENER'
  | 'LAURIER'
  | 'UPTOWN_WATERLOO'
  | 'UWATERLOO';

export type LandmarkInfo = {
  __typename?: 'LandmarkInfo';
  id: LandmarkId;
  location: GeoPoint;
  name: Scalars['String']['output'];
  shortName: Scalars['String']['output'];
};

export type Laundry =
  | 'IN_BUILDING'
  | 'IN_UNIT'
  | 'NONE';

export type Listing = {
  __typename?: 'Listing';
  availability: Availability;
  /** First day of the lease term. */
  availableFrom: Scalars['Date']['output'];
  /** Day after the lease term ends (exclusive). */
  availableUntil: Scalars['Date']['output'];
  bathrooms: Scalars['Float']['output'];
  /** 0 means studio. For a private room, the bedroom count of the whole unit. */
  bedrooms: Scalars['Int']['output'];
  createdAt: Scalars['DateTime']['output'];
  depositCents: Scalars['Int']['output'];
  description: Scalars['String']['output'];
  distances: Array<LandmarkDistance>;
  furnished: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  /** True when the signed-in user owns this listing. */
  isMine: Scalars['Boolean']['output'];
  landlord: Landlord;
  laundry: Laundry;
  leaseMonths: Scalars['Int']['output'];
  /** Approximate point inside the neighbourhood. */
  location: GeoPoint;
  neighbourhood: Neighbourhood;
  parking: Scalars['Boolean']['output'];
  petsAllowed: Scalars['Boolean']['output'];
  propertyKind: PropertyKind;
  publishedAt: Maybe<Scalars['DateTime']['output']>;
  rentCents: Scalars['Int']['output'];
  status: ListingStatus;
  /** Approximate street, never a unit address. */
  street: Scalars['String']['output'];
  title: Scalars['String']['output'];
  type: ListingType;
  updatedAt: Scalars['DateTime']['output'];
  utilitiesIncluded: Scalars['Boolean']['output'];
};

export type ListingConnection = {
  __typename?: 'ListingConnection';
  edges: Array<ListingEdge>;
  pageInfo: PageInfo;
};

export type ListingEdge = {
  __typename?: 'ListingEdge';
  cursor: Scalars['String']['output'];
  node: Listing;
};

export type ListingInput = {
  availableFrom: Scalars['Date']['input'];
  bathrooms: Scalars['Float']['input'];
  bedrooms: Scalars['Int']['input'];
  depositCents: Scalars['Int']['input'];
  description: Scalars['String']['input'];
  furnished: Scalars['Boolean']['input'];
  laundry: Laundry;
  leaseMonths: Scalars['Int']['input'];
  neighbourhood: Scalars['ID']['input'];
  parking: Scalars['Boolean']['input'];
  petsAllowed: Scalars['Boolean']['input'];
  propertyKind: PropertyKind;
  rentCents: Scalars['Int']['input'];
  street: Scalars['String']['input'];
  title: Scalars['String']['input'];
  type: ListingType;
  utilitiesIncluded: Scalars['Boolean']['input'];
};

export type ListingStatus =
  | 'ARCHIVED'
  | 'DRAFT'
  | 'PUBLISHED';

export type ListingType =
  | 'ENTIRE_PLACE'
  | 'PRIVATE_ROOM';

export type Mutation = {
  __typename?: 'Mutation';
  /** Cancels a booking that is still waiting for payment. */
  cancelBooking: Booking;
  /**
   * Sets the signed-in user's role: chosen after the first sign-in, and switchable later from
   * the account page. Takes effect on the next request.
   */
  chooseRole: Viewer;
  createListing: Listing;
  setListingStatus: Listing;
  signOut: Scalars['Boolean']['output'];
  /** Places a hold on the listing's term and returns a Stripe Checkout URL for the deposit. */
  startCheckout: CheckoutSession;
  updateListing: Listing;
};


export type MutationCancelBookingArgs = {
  id: Scalars['ID']['input'];
};


export type MutationChooseRoleArgs = {
  role: Role;
};


export type MutationCreateListingArgs = {
  input: ListingInput;
};


export type MutationSetListingStatusArgs = {
  id: Scalars['ID']['input'];
  status: ListingStatus;
};


export type MutationStartCheckoutArgs = {
  listingId: Scalars['ID']['input'];
};


export type MutationUpdateListingArgs = {
  id: Scalars['ID']['input'];
  input: ListingInput;
};

export type Neighbourhood = {
  __typename?: 'Neighbourhood';
  centre: GeoPoint;
  city: Scalars['String']['output'];
  /** From the neighbourhood's centre to each landmark, nearest first. */
  distances: Array<LandmarkDistance>;
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type PageInfo = {
  __typename?: 'PageInfo';
  endCursor: Maybe<Scalars['String']['output']>;
  hasNextPage: Scalars['Boolean']['output'];
};

export type PropertyKind =
  | 'APARTMENT'
  | 'BASEMENT'
  | 'CONDO'
  | 'HOUSE'
  | 'TOWNHOUSE';

export type Query = {
  __typename?: 'Query';
  /** Visible to the booking's tenant and to the listing's landlord. */
  booking: Maybe<Booking>;
  /** Bookings on the signed-in landlord's listings, optionally for one listing. */
  landlordBookings: Array<Booking>;
  landmarks: Array<LandmarkInfo>;
  /** Published listings for everyone; drafts and archived listings for their owner. */
  listing: Maybe<Listing>;
  listings: ListingConnection;
  me: Maybe<Viewer>;
  myBookings: Array<Booking>;
  myListings: Array<Listing>;
  neighbourhoods: Array<Neighbourhood>;
  /**
   * Natural-language search. With `query`, the model turns it into filters (rate limited);
   * with only `filters` (e.g. after the user removes a token), no model call is made.
   */
  search: SearchResult;
  signInOptions: SignInOptions;
};


export type QueryBookingArgs = {
  id: Scalars['ID']['input'];
};


export type QueryLandlordBookingsArgs = {
  listingId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryListingArgs = {
  id: Scalars['ID']['input'];
};


export type QueryListingsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  filters?: InputMaybe<SearchFiltersInput>;
  first?: InputMaybe<Scalars['Int']['input']>;
};


export type QuerySearchArgs = {
  filters?: InputMaybe<SearchFiltersInput>;
  query?: InputMaybe<Scalars['String']['input']>;
};

export type Role =
  | 'LANDLORD'
  | 'TENANT';

/** The filters the server actually ran. Null fields were not constrained. */
export type SearchFilters = {
  __typename?: 'SearchFilters';
  furnished: Maybe<Scalars['Boolean']['output']>;
  inUnitLaundry: Maybe<Scalars['Boolean']['output']>;
  leaseMonths: Maybe<Scalars['Int']['output']>;
  maxBedrooms: Maybe<Scalars['Int']['output']>;
  maxDistanceKm: Maybe<Scalars['Float']['output']>;
  maxRentCents: Maybe<Scalars['Int']['output']>;
  minBathrooms: Maybe<Scalars['Float']['output']>;
  minBedrooms: Maybe<Scalars['Int']['output']>;
  minRentCents: Maybe<Scalars['Int']['output']>;
  moveInFrom: Maybe<Scalars['Date']['output']>;
  moveInTo: Maybe<Scalars['Date']['output']>;
  near: Maybe<LandmarkId>;
  parking: Maybe<Scalars['Boolean']['output']>;
  petsAllowed: Maybe<Scalars['Boolean']['output']>;
  semanticQuery: Maybe<Scalars['String']['output']>;
  sort: Maybe<SearchSort>;
  type: Maybe<ListingType>;
  utilitiesIncluded: Maybe<Scalars['Boolean']['output']>;
};

export type SearchFiltersInput = {
  furnished?: InputMaybe<Scalars['Boolean']['input']>;
  inUnitLaundry?: InputMaybe<Scalars['Boolean']['input']>;
  leaseMonths?: InputMaybe<Scalars['Int']['input']>;
  maxBedrooms?: InputMaybe<Scalars['Int']['input']>;
  maxDistanceKm?: InputMaybe<Scalars['Float']['input']>;
  maxRentCents?: InputMaybe<Scalars['Int']['input']>;
  minBathrooms?: InputMaybe<Scalars['Float']['input']>;
  minBedrooms?: InputMaybe<Scalars['Int']['input']>;
  minRentCents?: InputMaybe<Scalars['Int']['input']>;
  moveInFrom?: InputMaybe<Scalars['Date']['input']>;
  moveInTo?: InputMaybe<Scalars['Date']['input']>;
  near?: InputMaybe<LandmarkId>;
  parking?: InputMaybe<Scalars['Boolean']['input']>;
  petsAllowed?: InputMaybe<Scalars['Boolean']['input']>;
  semanticQuery?: InputMaybe<Scalars['String']['input']>;
  sort?: InputMaybe<SearchSort>;
  type?: InputMaybe<ListingType>;
  utilitiesIncluded?: InputMaybe<Scalars['Boolean']['input']>;
};

export type SearchHit = {
  __typename?: 'SearchHit';
  /** Distance to the landmark in the filters, when there is one. */
  distanceKm: Maybe<Scalars['Float']['output']>;
  listing: Listing;
  /** Cosine similarity to the semantic part of the query (AI mode only). */
  similarity: Maybe<Scalars['Float']['output']>;
};

export type SearchMode =
  /** Filters were extracted from the query by the model and results ranked by semantic similarity. */
  | 'AI'
  /** The model was unavailable or skipped; filters came from the form and keywords. */
  | 'KEYWORD';

export type SearchResult = {
  __typename?: 'SearchResult';
  cached: Scalars['Boolean']['output'];
  filters: SearchFilters;
  hits: Array<SearchHit>;
  mode: SearchMode;
  /** Shown to the user, e.g. why search fell back to keyword mode. */
  notice: Maybe<Scalars['String']['output']>;
  tookMs: Scalars['Int']['output'];
};

export type SearchSort =
  | 'DISTANCE'
  | 'NEWEST'
  | 'PRICE_ASC'
  | 'PRICE_DESC'
  | 'RELEVANCE';

/** Which ways of signing in this deployment offers. */
export type SignInOptions = {
  __typename?: 'SignInOptions';
  /** Passwordless demo sign-in. Local development and E2E tests only; never in production. */
  devLogin: Scalars['Boolean']['output'];
  /** Google OAuth is configured. */
  google: Scalars['Boolean']['output'];
};

/** The signed-in user. The only type that exposes an email address. */
export type Viewer = {
  __typename?: 'Viewer';
  avatarUrl: Maybe<Scalars['String']['output']>;
  email: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  /** Created by the passwordless demo sign-in (local and E2E only). */
  isDemo: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  /** Null until the user picks tenant or landlord. */
  role: Maybe<Role>;
};



export type ResolverTypeWrapper<T> = Promise<T> | T;


export type ResolverWithResolve<TResult, TParent, TContext, TArgs> = {
  resolve: ResolverFn<TResult, TParent, TContext, TArgs>;
};
export type Resolver<TResult, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = ResolverFn<TResult, TParent, TContext, TArgs> | ResolverWithResolve<TResult, TParent, TContext, TArgs>;

export type ResolverFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => Promise<TResult> | TResult;

export type SubscriptionSubscribeFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => AsyncIterable<TResult> | Promise<AsyncIterable<TResult>>;

export type SubscriptionResolveFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;

export interface SubscriptionSubscriberObject<TResult, TKey extends string, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<{ [key in TKey]: TResult }, TParent, TContext, TArgs>;
  resolve?: SubscriptionResolveFn<TResult, { [key in TKey]: TResult }, TContext, TArgs>;
}

export interface SubscriptionResolverObject<TResult, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<any, TParent, TContext, TArgs>;
  resolve: SubscriptionResolveFn<TResult, any, TContext, TArgs>;
}

export type SubscriptionObject<TResult, TKey extends string, TParent, TContext, TArgs> =
  | SubscriptionSubscriberObject<TResult, TKey, TParent, TContext, TArgs>
  | SubscriptionResolverObject<TResult, TParent, TContext, TArgs>;

export type SubscriptionResolver<TResult, TKey extends string, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> =
  | ((...args: any[]) => SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>)
  | SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>;

export type TypeResolveFn<TTypes, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (
  parent: TParent,
  context: TContext,
  info: GraphQLResolveInfo
) => Maybe<TTypes> | Promise<Maybe<TTypes>>;

export type IsTypeOfResolverFn<T = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (obj: T, context: TContext, info: GraphQLResolveInfo) => boolean | Promise<boolean>;

export type NextResolverFn<T> = () => Promise<T>;

export type DirectiveResolverFn<TResult = Record<PropertyKey, never>, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = (
  next: NextResolverFn<TResult>,
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;





/** Mapping between all available schema types and the resolvers types */
export type ResolversTypes = {
  Availability: Availability;
  Booking: ResolverTypeWrapper<BookingRow>;
  BookingParty: ResolverTypeWrapper<UserRow>;
  BookingStatus: BookingStatus;
  Boolean: ResolverTypeWrapper<Scalars['Boolean']['output']>;
  CheckoutSession: ResolverTypeWrapper<CheckoutSessionParent>;
  Date: ResolverTypeWrapper<Scalars['Date']['output']>;
  DateTime: ResolverTypeWrapper<Scalars['DateTime']['output']>;
  Float: ResolverTypeWrapper<Scalars['Float']['output']>;
  GeoPoint: ResolverTypeWrapper<GeoPoint>;
  ID: ResolverTypeWrapper<Scalars['ID']['output']>;
  Int: ResolverTypeWrapper<Scalars['Int']['output']>;
  Landlord: ResolverTypeWrapper<LandlordParent>;
  LandmarkDistance: ResolverTypeWrapper<Omit<LandmarkDistance, 'landmark'> & { landmark: ResolversTypes['LandmarkInfo'] }>;
  LandmarkId: LandmarkId;
  LandmarkInfo: ResolverTypeWrapper<LandmarkRecord>;
  Laundry: Laundry;
  Listing: ResolverTypeWrapper<ListingParent>;
  ListingConnection: ResolverTypeWrapper<Omit<ListingConnection, 'edges'> & { edges: Array<ResolversTypes['ListingEdge']> }>;
  ListingEdge: ResolverTypeWrapper<Omit<ListingEdge, 'node'> & { node: ResolversTypes['Listing'] }>;
  ListingInput: ListingInput;
  ListingStatus: ListingStatus;
  ListingType: ListingType;
  Mutation: ResolverTypeWrapper<Record<PropertyKey, never>>;
  Neighbourhood: ResolverTypeWrapper<NeighbourhoodRecord>;
  PageInfo: ResolverTypeWrapper<PageInfo>;
  PropertyKind: PropertyKind;
  Query: ResolverTypeWrapper<Record<PropertyKey, never>>;
  Role: Role;
  SearchFilters: ResolverTypeWrapper<SearchFilters>;
  SearchFiltersInput: SearchFiltersInput;
  SearchHit: ResolverTypeWrapper<SearchHitParent>;
  SearchMode: SearchMode;
  SearchResult: ResolverTypeWrapper<SearchResultParent>;
  SearchSort: SearchSort;
  SignInOptions: ResolverTypeWrapper<SignInOptions>;
  String: ResolverTypeWrapper<Scalars['String']['output']>;
  Viewer: ResolverTypeWrapper<UserRow>;
};

/** Mapping between all available schema types and the resolvers parents */
export type ResolversParentTypes = {
  Booking: BookingRow;
  BookingParty: UserRow;
  Boolean: Scalars['Boolean']['output'];
  CheckoutSession: CheckoutSessionParent;
  Date: Scalars['Date']['output'];
  DateTime: Scalars['DateTime']['output'];
  Float: Scalars['Float']['output'];
  GeoPoint: GeoPoint;
  ID: Scalars['ID']['output'];
  Int: Scalars['Int']['output'];
  Landlord: LandlordParent;
  LandmarkDistance: Omit<LandmarkDistance, 'landmark'> & { landmark: ResolversParentTypes['LandmarkInfo'] };
  LandmarkInfo: LandmarkRecord;
  Listing: ListingParent;
  ListingConnection: Omit<ListingConnection, 'edges'> & { edges: Array<ResolversParentTypes['ListingEdge']> };
  ListingEdge: Omit<ListingEdge, 'node'> & { node: ResolversParentTypes['Listing'] };
  ListingInput: ListingInput;
  Mutation: Record<PropertyKey, never>;
  Neighbourhood: NeighbourhoodRecord;
  PageInfo: PageInfo;
  Query: Record<PropertyKey, never>;
  SearchFilters: SearchFilters;
  SearchFiltersInput: SearchFiltersInput;
  SearchHit: SearchHitParent;
  SearchResult: SearchResultParent;
  SignInOptions: SignInOptions;
  String: Scalars['String']['output'];
  Viewer: UserRow;
};

export type AuthDirectiveArgs = {
  requires?: Maybe<Array<Role>>;
};

export type AuthDirectiveResolver<Result, Parent, ContextType = GraphQLContext, Args = AuthDirectiveArgs> = DirectiveResolverFn<Result, Parent, ContextType, Args>;

export type PublicDirectiveArgs = { };

export type PublicDirectiveResolver<Result, Parent, ContextType = GraphQLContext, Args = PublicDirectiveArgs> = DirectiveResolverFn<Result, Parent, ContextType, Args>;

export type BookingResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['Booking'] = ResolversParentTypes['Booking']> = {
  cancelledAt?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  confirmedAt?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  currency?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  depositCents?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  holdExpiresAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  listing?: Resolver<ResolversTypes['Listing'], ParentType, ContextType>;
  moveIn?: Resolver<ResolversTypes['Date'], ParentType, ContextType>;
  moveOut?: Resolver<ResolversTypes['Date'], ParentType, ContextType>;
  refundedAt?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['BookingStatus'], ParentType, ContextType>;
  tenant?: Resolver<ResolversTypes['BookingParty'], ParentType, ContextType>;
};

export type BookingPartyResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['BookingParty'] = ResolversParentTypes['BookingParty']> = {
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type CheckoutSessionResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['CheckoutSession'] = ResolversParentTypes['CheckoutSession']> = {
  booking?: Resolver<ResolversTypes['Booking'], ParentType, ContextType>;
  url?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export interface DateScalarConfig extends GraphQLScalarTypeConfig<ResolversTypes['Date'], any> {
  name: 'Date';
}

export interface DateTimeScalarConfig extends GraphQLScalarTypeConfig<ResolversTypes['DateTime'], any> {
  name: 'DateTime';
}

export type GeoPointResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['GeoPoint'] = ResolversParentTypes['GeoPoint']> = {
  lat?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  lng?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
};

export type LandlordResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['Landlord'] = ResolversParentTypes['Landlord']> = {
  avatarUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type LandmarkDistanceResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['LandmarkDistance'] = ResolversParentTypes['LandmarkDistance']> = {
  km?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  landmark?: Resolver<ResolversTypes['LandmarkInfo'], ParentType, ContextType>;
  walkMinutes?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type LandmarkInfoResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['LandmarkInfo'] = ResolversParentTypes['LandmarkInfo']> = {
  id?: Resolver<ResolversTypes['LandmarkId'], ParentType, ContextType>;
  location?: Resolver<ResolversTypes['GeoPoint'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  shortName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ListingResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['Listing'] = ResolversParentTypes['Listing']> = {
  availability?: Resolver<ResolversTypes['Availability'], ParentType, ContextType>;
  availableFrom?: Resolver<ResolversTypes['Date'], ParentType, ContextType>;
  availableUntil?: Resolver<ResolversTypes['Date'], ParentType, ContextType>;
  bathrooms?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  bedrooms?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  depositCents?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  distances?: Resolver<Array<ResolversTypes['LandmarkDistance']>, ParentType, ContextType>;
  furnished?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isMine?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  landlord?: Resolver<ResolversTypes['Landlord'], ParentType, ContextType>;
  laundry?: Resolver<ResolversTypes['Laundry'], ParentType, ContextType>;
  leaseMonths?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  location?: Resolver<ResolversTypes['GeoPoint'], ParentType, ContextType>;
  neighbourhood?: Resolver<ResolversTypes['Neighbourhood'], ParentType, ContextType>;
  parking?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  petsAllowed?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  propertyKind?: Resolver<ResolversTypes['PropertyKind'], ParentType, ContextType>;
  publishedAt?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  rentCents?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['ListingStatus'], ParentType, ContextType>;
  street?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  type?: Resolver<ResolversTypes['ListingType'], ParentType, ContextType>;
  updatedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  utilitiesIncluded?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
};

export type ListingConnectionResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['ListingConnection'] = ResolversParentTypes['ListingConnection']> = {
  edges?: Resolver<Array<ResolversTypes['ListingEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
};

export type ListingEdgeResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['ListingEdge'] = ResolversParentTypes['ListingEdge']> = {
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<ResolversTypes['Listing'], ParentType, ContextType>;
};

export type MutationResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['Mutation'] = ResolversParentTypes['Mutation']> = {
  cancelBooking?: Resolver<ResolversTypes['Booking'], ParentType, ContextType, RequireFields<MutationCancelBookingArgs, 'id'>>;
  chooseRole?: Resolver<ResolversTypes['Viewer'], ParentType, ContextType, RequireFields<MutationChooseRoleArgs, 'role'>>;
  createListing?: Resolver<ResolversTypes['Listing'], ParentType, ContextType, RequireFields<MutationCreateListingArgs, 'input'>>;
  setListingStatus?: Resolver<ResolversTypes['Listing'], ParentType, ContextType, RequireFields<MutationSetListingStatusArgs, 'id' | 'status'>>;
  signOut?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  startCheckout?: Resolver<ResolversTypes['CheckoutSession'], ParentType, ContextType, RequireFields<MutationStartCheckoutArgs, 'listingId'>>;
  updateListing?: Resolver<ResolversTypes['Listing'], ParentType, ContextType, RequireFields<MutationUpdateListingArgs, 'id' | 'input'>>;
};

export type NeighbourhoodResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['Neighbourhood'] = ResolversParentTypes['Neighbourhood']> = {
  centre?: Resolver<ResolversTypes['GeoPoint'], ParentType, ContextType>;
  city?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  distances?: Resolver<Array<ResolversTypes['LandmarkDistance']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type PageInfoResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['PageInfo'] = ResolversParentTypes['PageInfo']> = {
  endCursor?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  hasNextPage?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
};

export type QueryResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['Query'] = ResolversParentTypes['Query']> = {
  booking?: Resolver<Maybe<ResolversTypes['Booking']>, ParentType, ContextType, RequireFields<QueryBookingArgs, 'id'>>;
  landlordBookings?: Resolver<Array<ResolversTypes['Booking']>, ParentType, ContextType, Partial<QueryLandlordBookingsArgs>>;
  landmarks?: Resolver<Array<ResolversTypes['LandmarkInfo']>, ParentType, ContextType>;
  listing?: Resolver<Maybe<ResolversTypes['Listing']>, ParentType, ContextType, RequireFields<QueryListingArgs, 'id'>>;
  listings?: Resolver<ResolversTypes['ListingConnection'], ParentType, ContextType, Partial<QueryListingsArgs>>;
  me?: Resolver<Maybe<ResolversTypes['Viewer']>, ParentType, ContextType>;
  myBookings?: Resolver<Array<ResolversTypes['Booking']>, ParentType, ContextType>;
  myListings?: Resolver<Array<ResolversTypes['Listing']>, ParentType, ContextType>;
  neighbourhoods?: Resolver<Array<ResolversTypes['Neighbourhood']>, ParentType, ContextType>;
  search?: Resolver<ResolversTypes['SearchResult'], ParentType, ContextType, Partial<QuerySearchArgs>>;
  signInOptions?: Resolver<ResolversTypes['SignInOptions'], ParentType, ContextType>;
};

export type SearchFiltersResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['SearchFilters'] = ResolversParentTypes['SearchFilters']> = {
  furnished?: Resolver<Maybe<ResolversTypes['Boolean']>, ParentType, ContextType>;
  inUnitLaundry?: Resolver<Maybe<ResolversTypes['Boolean']>, ParentType, ContextType>;
  leaseMonths?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  maxBedrooms?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  maxDistanceKm?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  maxRentCents?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  minBathrooms?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  minBedrooms?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  minRentCents?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  moveInFrom?: Resolver<Maybe<ResolversTypes['Date']>, ParentType, ContextType>;
  moveInTo?: Resolver<Maybe<ResolversTypes['Date']>, ParentType, ContextType>;
  near?: Resolver<Maybe<ResolversTypes['LandmarkId']>, ParentType, ContextType>;
  parking?: Resolver<Maybe<ResolversTypes['Boolean']>, ParentType, ContextType>;
  petsAllowed?: Resolver<Maybe<ResolversTypes['Boolean']>, ParentType, ContextType>;
  semanticQuery?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sort?: Resolver<Maybe<ResolversTypes['SearchSort']>, ParentType, ContextType>;
  type?: Resolver<Maybe<ResolversTypes['ListingType']>, ParentType, ContextType>;
  utilitiesIncluded?: Resolver<Maybe<ResolversTypes['Boolean']>, ParentType, ContextType>;
};

export type SearchHitResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['SearchHit'] = ResolversParentTypes['SearchHit']> = {
  distanceKm?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  listing?: Resolver<ResolversTypes['Listing'], ParentType, ContextType>;
  similarity?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
};

export type SearchResultResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['SearchResult'] = ResolversParentTypes['SearchResult']> = {
  cached?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  filters?: Resolver<ResolversTypes['SearchFilters'], ParentType, ContextType>;
  hits?: Resolver<Array<ResolversTypes['SearchHit']>, ParentType, ContextType>;
  mode?: Resolver<ResolversTypes['SearchMode'], ParentType, ContextType>;
  notice?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  tookMs?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type SignInOptionsResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['SignInOptions'] = ResolversParentTypes['SignInOptions']> = {
  devLogin?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  google?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
};

export type ViewerResolvers<ContextType = GraphQLContext, ParentType extends ResolversParentTypes['Viewer'] = ResolversParentTypes['Viewer']> = {
  avatarUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  email?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isDemo?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  role?: Resolver<Maybe<ResolversTypes['Role']>, ParentType, ContextType>;
};

export type Resolvers<ContextType = GraphQLContext> = {
  Booking?: BookingResolvers<ContextType>;
  BookingParty?: BookingPartyResolvers<ContextType>;
  CheckoutSession?: CheckoutSessionResolvers<ContextType>;
  Date?: GraphQLScalarType;
  DateTime?: GraphQLScalarType;
  GeoPoint?: GeoPointResolvers<ContextType>;
  Landlord?: LandlordResolvers<ContextType>;
  LandmarkDistance?: LandmarkDistanceResolvers<ContextType>;
  LandmarkInfo?: LandmarkInfoResolvers<ContextType>;
  Listing?: ListingResolvers<ContextType>;
  ListingConnection?: ListingConnectionResolvers<ContextType>;
  ListingEdge?: ListingEdgeResolvers<ContextType>;
  Mutation?: MutationResolvers<ContextType>;
  Neighbourhood?: NeighbourhoodResolvers<ContextType>;
  PageInfo?: PageInfoResolvers<ContextType>;
  Query?: QueryResolvers<ContextType>;
  SearchFilters?: SearchFiltersResolvers<ContextType>;
  SearchHit?: SearchHitResolvers<ContextType>;
  SearchResult?: SearchResultResolvers<ContextType>;
  SignInOptions?: SignInOptionsResolvers<ContextType>;
  Viewer?: ViewerResolvers<ContextType>;
};

export type DirectiveResolvers<ContextType = GraphQLContext> = {
  auth?: AuthDirectiveResolver<any, any, ContextType>;
  public?: PublicDirectiveResolver<any, any, ContextType>;
};
