import {
  type Availability,
  BOOKING,
  formatCad,
  type LaundryType,
  type ListingType,
  type PropertyKind,
} from '@wr/shared';

/**
 * Words for listing facts, shared by listing rows, the listing page and (later) search results,
 * so a listing reads the same everywhere.
 */

const KIND_NOUN: Record<PropertyKind, string> = {
  APARTMENT: 'apartment',
  HOUSE: 'house',
  TOWNHOUSE: 'townhouse',
  CONDO: 'condo',
  BASEMENT: 'basement apartment',
};

/**
 * "Private room in a 5-bedroom house", "2-bedroom apartment", "Studio condo",
 * "Basement studio".
 */
export function describeListingType({
  type,
  propertyKind,
  bedrooms,
}: {
  type: ListingType;
  propertyKind: PropertyKind;
  bedrooms: number;
}): string {
  const noun = KIND_NOUN[propertyKind];
  switch (type) {
    case 'PRIVATE_ROOM':
      // "an 8-bedroom", "a 5-bedroom" (said "eight", "five").
      return `Private room in ${bedrooms === 8 ? 'an' : 'a'} ${bedrooms}-bedroom ${noun}`;
    case 'ENTIRE_PLACE':
      if (bedrooms > 0) return `${bedrooms}-bedroom ${noun}`;
      switch (propertyKind) {
        case 'BASEMENT':
          return 'Basement studio';
        case 'HOUSE':
        case 'TOWNHOUSE':
          return `Studio in a ${noun}`;
        case 'APARTMENT':
        case 'CONDO':
          return `Studio ${noun}`;
      }
  }
}

/** "1 bath", "1.5 baths", "Half bath". */
export function formatBathrooms(bathrooms: number): string {
  if (bathrooms === 0.5) return 'Half bath';
  return bathrooms === 1 ? '1 bath' : `${bathrooms} baths`;
}

/** "$980". Rent is always per month. */
export function formatRent(rentCents: number): string {
  return formatCad(rentCents);
}

/** "12-month lease". */
export function formatLeaseLength(leaseMonths: number): string {
  return `${leaseMonths}-month lease`;
}

export const LAUNDRY_LABELS: Record<LaundryType, string> = {
  IN_UNIT: 'In-suite laundry',
  IN_BUILDING: 'Laundry in the building',
  NONE: 'No laundry on site',
};

/** What the listing includes, as short phrases, most decisive first. Only what it has. */
export function listingFeatures(listing: {
  furnished: boolean;
  utilitiesIncluded: boolean;
  laundry: LaundryType;
  parking: boolean;
  petsAllowed: boolean;
}): string[] {
  return [
    listing.furnished ? 'Furnished' : null,
    listing.utilitiesIncluded ? 'Utilities included' : null,
    listing.laundry === 'IN_UNIT' ? 'In-suite laundry' : null,
    listing.parking ? 'Parking' : null,
    listing.petsAllowed ? 'Pets allowed' : null,
  ].filter((feature): feature is string => feature !== null);
}

export interface AvailabilityText {
  /** One or two words: "Available", "On hold", "Reserved". */
  label: string;
  /** A sentence explaining what that means for someone who wants the place. */
  detail: string;
}

export const AVAILABILITY_TEXT: Record<Availability, AvailabilityText> = {
  AVAILABLE: {
    label: 'Available',
    detail: 'No one has reserved this term yet.',
  },
  ON_HOLD: {
    label: 'On hold',
    detail: `Someone is paying the deposit right now. If they don’t finish within ${BOOKING.holdMinutes} minutes, the term opens up again.`,
  },
  RESERVED: {
    label: 'Reserved',
    detail: 'A tenant has paid the deposit for this term.',
  },
};

const KM = new Intl.NumberFormat('en-CA', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const WHOLE_KM = new Intl.NumberFormat('en-CA', { maximumFractionDigits: 0 });

/** "0.9 km", "12 km". */
export function formatKm(km: number): string {
  return `${km < 10 ? KM.format(km) : WHOLE_KM.format(km)} km`;
}

/** Past an hour on foot, the exact walking time stops being useful. */
export const WALKABLE_MINUTES = 60;

/** "12 min walk", or null when it's more than an hour on foot. */
export function formatWalk(walkMinutes: number): string | null {
  return walkMinutes <= WALKABLE_MINUTES ? `${walkMinutes} min walk` : null;
}

const PUBLISHED = new Intl.DateTimeFormat('en-CA', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'America/Toronto',
});

/** An instant as a Waterloo calendar date: "Nov 12, 2026". */
export function formatInstantDate(iso: string): string {
  return PUBLISHED.format(new Date(iso));
}

const NBSP = String.fromCharCode(0xa0);

/**
 * "Sep 1, 2027 – Apr 30, 2028" that wraps only around the dash, never inside a date. The spaces
 * beside the dash stay ordinary so whichever side the line breaks on, the space collapses (a
 * non-breaking one would indent the next line).
 */
export function keepDatesWhole(range: string): string {
  return range
    .split(' – ')
    .map((date) => date.replaceAll(' ', NBSP))
    .join(' – ');
}
