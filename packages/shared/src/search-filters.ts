import { z } from 'zod';

import { isIsoDate } from './dates.js';
import { LEASE_TERMS, LISTING_TYPES, SEARCH_SORTS } from './enums.js';
import { DEFAULT_NEAR_KM, LANDMARK_IDS } from './landmarks.js';
import { LIMITS } from './limits.js';

export const isoDateSchema = z.string().refine(isIsoDate, 'Expected a calendar date as YYYY-MM-DD');

const bedrooms = z.int().min(0).max(LIMITS.bedroomsMax);
const rentCents = z.int().min(0).max(LIMITS.rentCentsMax);

/**
 * Structured search filters as the API accepts them (GraphQL `SearchFiltersInput`) and returns
 * them (`SearchFilters`). Money is in cents. Every field is optional; null means "no constraint".
 */
export const SearchFiltersSchema = z
  .strictObject({
    minBedrooms: bedrooms.nullish(),
    maxBedrooms: bedrooms.nullish(),
    minBathrooms: z.number().min(LIMITS.bathroomsMin).max(LIMITS.bathroomsMax).nullish(),
    minRentCents: rentCents.nullish(),
    maxRentCents: rentCents.nullish(),
    type: z.enum(LISTING_TYPES).nullish(),
    near: z.enum(LANDMARK_IDS).nullish(),
    maxDistanceKm: z.number().min(LIMITS.maxDistanceKmMin).max(LIMITS.maxDistanceKmMax).nullish(),
    furnished: z.boolean().nullish(),
    petsAllowed: z.boolean().nullish(),
    utilitiesIncluded: z.boolean().nullish(),
    parking: z.boolean().nullish(),
    inUnitLaundry: z.boolean().nullish(),
    leaseMonths: z.literal([...LEASE_TERMS]).nullish(),
    moveInFrom: isoDateSchema.nullish(),
    moveInTo: isoDateSchema.nullish(),
    semanticQuery: z.string().trim().max(LIMITS.semanticQueryMaxLength).nullish(),
    sort: z.enum(SEARCH_SORTS).nullish(),
  })
  .superRefine((f, ctx) => {
    if (f.minBedrooms != null && f.maxBedrooms != null && f.minBedrooms > f.maxBedrooms) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxBedrooms'],
        message: 'Must be at least minBedrooms',
      });
    }
    if (f.minRentCents != null && f.maxRentCents != null && f.minRentCents > f.maxRentCents) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxRentCents'],
        message: 'Must be at least minRentCents',
      });
    }
    if (f.moveInFrom != null && f.moveInTo != null && f.moveInFrom > f.moveInTo) {
      ctx.addIssue({
        code: 'custom',
        path: ['moveInTo'],
        message: 'Must be on or after moveInFrom',
      });
    }
  });

export type SearchFiltersInput = z.input<typeof SearchFiltersSchema>;
type Parsed = z.output<typeof SearchFiltersSchema>;

/** Normalized filters: every key present, `null` when unconstrained. */
export type SearchFilters = { [K in keyof Parsed]-?: NonNullable<Parsed[K]> | null };
export type SearchFilterKey = keyof SearchFilters;

export const SEARCH_FILTER_KEYS = Object.keys(SearchFiltersSchema.shape) as SearchFilterKey[];

export const EMPTY_FILTERS: Readonly<SearchFilters> = Object.freeze(
  Object.fromEntries(SEARCH_FILTER_KEYS.map((k) => [k, null])) as SearchFilters,
);

/**
 * Fills defaults and removes meaningless combinations. Never throws; validate with
 * `SearchFiltersSchema` first.
 */
export function normalizeFilters(parsed: Parsed): SearchFilters {
  const out: SearchFilters = { ...EMPTY_FILTERS };
  for (const key of SEARCH_FILTER_KEYS) {
    const value = parsed[key];
    (out as Record<string, unknown>)[key] = value === undefined ? null : value;
  }
  if (out.semanticQuery !== null && out.semanticQuery.trim() === '') out.semanticQuery = null;
  if (out.near === null) out.maxDistanceKm = null;
  else if (out.maxDistanceKm === null) out.maxDistanceKm = DEFAULT_NEAR_KM;
  if (out.sort === 'DISTANCE' && out.near === null) out.sort = null;
  return out;
}

/** Applies explicit overrides (keys present in `override`, including explicit nulls) on top of `base`. */
export function mergeFilters(
  base: SearchFilters,
  override: Partial<SearchFilters> | undefined,
): SearchFilters {
  if (!override) return base;
  const merged: SearchFilters = { ...base };
  for (const key of SEARCH_FILTER_KEYS) {
    if (Object.prototype.hasOwnProperty.call(override, key) && override[key] !== undefined) {
      (merged as Record<string, unknown>)[key] = override[key];
    }
  }
  return merged;
}

/** Stable string for cache keys: sorted keys, nulls dropped. */
export function canonicalFilters(filters: SearchFilters): string {
  const entries = SEARCH_FILTER_KEYS.filter((k) => filters[k] !== null)
    .sort()
    .map((k) => [k, filters[k]] as const);
  return JSON.stringify(Object.fromEntries(entries));
}

export function activeFilterCount(filters: SearchFilters): number {
  return SEARCH_FILTER_KEYS.filter(
    (k) => filters[k] !== null && k !== 'sort' && k !== 'semanticQuery',
  ).length;
}
