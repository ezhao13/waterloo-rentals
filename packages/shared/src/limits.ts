/** Limits shared by validation on both sides of the wire. */
export const LIMITS = {
  queryMaxLength: 200,
  semanticQueryMaxLength: 200,
  searchResultLimit: 30,
  pageSizeDefault: 20,
  pageSizeMax: 50,
  titleMin: 8,
  titleMax: 120,
  descriptionMin: 40,
  descriptionMax: 4000,
  rentCentsMin: 20_000,
  rentCentsMax: 1_000_000,
  depositCentsMin: 5_000,
  depositCentsMax: 200_000,
  bedroomsMax: 8,
  bathroomsMin: 0.5,
  bathroomsMax: 6,
  maxDistanceKmMin: 0.2,
  maxDistanceKmMax: 15,
} as const;

/** Booking holds: Stripe sessions live at least 30 min, so the DB hold outlives the session. */
export const BOOKING = {
  holdMinutes: 35,
  checkoutSessionMinutes: 31,
  currency: 'cad',
} as const;
