/** Domain enums shared by the API (GraphQL enums mirror these) and the web app. */

export const ROLES = ['TENANT', 'LANDLORD'] as const;
export type Role = (typeof ROLES)[number];

export const LISTING_TYPES = ['ENTIRE_PLACE', 'PRIVATE_ROOM'] as const;
export type ListingType = (typeof LISTING_TYPES)[number];

export const PROPERTY_KINDS = ['APARTMENT', 'HOUSE', 'TOWNHOUSE', 'CONDO', 'BASEMENT'] as const;
export type PropertyKind = (typeof PROPERTY_KINDS)[number];

export const LAUNDRY_TYPES = ['IN_UNIT', 'IN_BUILDING', 'NONE'] as const;
export type LaundryType = (typeof LAUNDRY_TYPES)[number];

export const LISTING_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

/** Waterloo leases follow academic terms: one term (sublet), two terms, or a full year. */
export const LEASE_TERMS = [4, 8, 12] as const;
export type LeaseMonths = (typeof LEASE_TERMS)[number];

export const SEARCH_SORTS = ['RELEVANCE', 'PRICE_ASC', 'PRICE_DESC', 'DISTANCE', 'NEWEST'] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export const BOOKING_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'EXPIRED',
  'CANCELLED',
  'REFUNDED',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const AVAILABILITIES = ['AVAILABLE', 'ON_HOLD', 'RESERVED'] as const;
export type Availability = (typeof AVAILABILITIES)[number];
