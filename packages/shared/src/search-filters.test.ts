import { describe, expect, it } from 'vitest';

import { ListingInputSchema } from './listing-input.js';
import {
  EMPTY_FILTERS,
  SearchFiltersSchema,
  canonicalFilters,
  mergeFilters,
  normalizeFilters,
} from './search-filters.js';

describe('SearchFiltersSchema + normalizeFilters', () => {
  it('fills nulls and the default radius for a landmark', () => {
    const f = normalizeFilters(
      SearchFiltersSchema.parse({ near: 'UWATERLOO', maxRentCents: 100_000 }),
    );
    expect(f.maxDistanceKm).toBe(1.5);
    expect(f.minBedrooms).toBeNull();
    expect(Object.keys(f).sort()).toEqual(Object.keys(EMPTY_FILTERS).sort());
  });

  it('rejects contradictions and unknown keys', () => {
    expect(SearchFiltersSchema.safeParse({ minBedrooms: 3, maxBedrooms: 2 }).success).toBe(false);
    expect(
      SearchFiltersSchema.safeParse({ moveInFrom: '2027-05-01', moveInTo: '2027-01-01' }).success,
    ).toBe(false);
    expect(SearchFiltersSchema.safeParse({ maxRentCents: -100 }).success).toBe(false);
    expect(SearchFiltersSchema.safeParse({ dropTable: true }).success).toBe(false);
  });

  it('drops a radius when no landmark is set', () => {
    expect(
      normalizeFilters(SearchFiltersSchema.parse({ maxDistanceKm: 3 })).maxDistanceKm,
    ).toBeNull();
  });
});

describe('mergeFilters', () => {
  it('lets explicit overrides (including null) win and ignores undefined', () => {
    const base = {
      ...EMPTY_FILTERS,
      maxRentCents: 100_000,
      near: 'UWATERLOO' as const,
      maxDistanceKm: 1.5,
    };
    const merged = mergeFilters(base, { maxRentCents: null, minBedrooms: 2, near: undefined });
    expect(merged.maxRentCents).toBeNull();
    expect(merged.minBedrooms).toBe(2);
    expect(merged.near).toBe('UWATERLOO');
  });
});

describe('canonicalFilters', () => {
  it('is independent of key order and ignores nulls', () => {
    const a = { ...EMPTY_FILTERS, minBedrooms: 2, maxRentCents: 100_000 };
    const b = { ...EMPTY_FILTERS, maxRentCents: 100_000, minBedrooms: 2 };
    expect(canonicalFilters(a)).toBe(canonicalFilters(b));
    expect(canonicalFilters(a)).toBe('{"maxRentCents":100000,"minBedrooms":2}');
  });
});

describe('ListingInputSchema', () => {
  const valid = {
    title: 'Bright room near Lester St',
    description:
      'A bright, quiet room in a two-bedroom apartment, eight minutes from campus on foot.',
    type: 'PRIVATE_ROOM',
    propertyKind: 'APARTMENT',
    bedrooms: 2,
    bathrooms: 1,
    rentCents: 95_000,
    depositCents: 25_000,
    availableFrom: '2027-01-01',
    leaseMonths: 4,
    furnished: true,
    petsAllowed: false,
    utilitiesIncluded: true,
    parking: false,
    laundry: 'IN_BUILDING',
    neighbourhood: 'northdale',
    street: 'Lester St near Columbia St W',
  };

  it('accepts a realistic listing', () => {
    expect(ListingInputSchema.safeParse(valid).success).toBe(true);
  });

  it("enforces Ontario's one-month deposit cap and room/bedroom consistency", () => {
    expect(ListingInputSchema.safeParse({ ...valid, depositCents: 96_000 }).success).toBe(false);
    expect(ListingInputSchema.safeParse({ ...valid, bedrooms: 0 }).success).toBe(false);
  });

  it('rejects unknown neighbourhoods, half-step violations and extra fields', () => {
    expect(ListingInputSchema.safeParse({ ...valid, neighbourhood: 'atlantis' }).success).toBe(
      false,
    );
    expect(ListingInputSchema.safeParse({ ...valid, bathrooms: 1.25 }).success).toBe(false);
    expect(ListingInputSchema.safeParse({ ...valid, landlordId: 'someone-else' }).success).toBe(
      false,
    );
  });
});
