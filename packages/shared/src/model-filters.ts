/**
 * The contract between the language model and the search engine.
 *
 * One table of field specs produces BOTH the strict JSON Schema sent to OpenAI as the function's
 * parameters AND the Zod schema that validates whatever comes back, so the two cannot drift.
 * The model only ever fills in these fields; it never sees listing data and never writes SQL.
 */
import { z } from 'zod';

import { isIsoDate } from './dates.js';
import { LEASE_TERMS, LISTING_TYPES, SEARCH_SORTS } from './enums.js';
import { DEFAULT_NEAR_KM, LANDMARK_IDS } from './landmarks.js';
import { LIMITS } from './limits.js';
import type { SearchFilters } from './search-filters.js';

type JsonSchema = Record<string, unknown>;

interface FieldSpec<T extends z.ZodType> {
  readonly zod: z.ZodNullable<T>;
  readonly json: JsonSchema;
}

function field<T extends z.ZodType>(zod: T, json: JsonSchema, description: string): FieldSpec<T> {
  // Strict mode requires every property to be listed as required; "optional" is expressed as null.
  return { zod: zod.nullable(), json: { description, anyOf: [json, { type: 'null' }] } };
}

const isoDate = z.string().refine(isIsoDate, 'Expected YYYY-MM-DD');

const FIELDS = {
  minBedrooms: field(
    z.int().min(0).max(LIMITS.bedroomsMax),
    { type: 'integer', minimum: 0, maximum: LIMITS.bedroomsMax },
    'Minimum bedrooms in the unit (0 = studio). For "N-bed" or "N bedroom" set minBedrooms and maxBedrooms both to N; for "N+ bed" set only minBedrooms.',
  ),
  maxBedrooms: field(
    z.int().min(0).max(LIMITS.bedroomsMax),
    { type: 'integer', minimum: 0, maximum: LIMITS.bedroomsMax },
    'Maximum bedrooms in the unit. See minBedrooms.',
  ),
  minBathrooms: field(
    z.number().min(LIMITS.bathroomsMin).max(LIMITS.bathroomsMax),
    { type: 'number', minimum: LIMITS.bathroomsMin, maximum: LIMITS.bathroomsMax },
    'Minimum bathrooms, e.g. "2 bath" -> 2, "own bathroom" -> 1.',
  ),
  minRent: field(
    z.int().min(0).max(10_000),
    { type: 'integer', minimum: 0, maximum: 10_000 },
    'Lowest monthly rent the renter wants, in whole Canadian dollars. Rarely set.',
  ),
  maxRent: field(
    z.int().min(100).max(10_000),
    { type: 'integer', minimum: 100, maximum: 10_000 },
    'Highest monthly rent in whole Canadian dollars: "under $1000", "below 1k", "max 1,000", "budget 1000" -> 1000.',
  ),
  listingType: field(
    z.enum(LISTING_TYPES),
    { type: 'string', enum: [...LISTING_TYPES] },
    'PRIVATE_ROOM for a room in a shared unit ("room", "roommates", "shared house"). ENTIRE_PLACE for a whole unit ("whole apartment", "my own place", "no roommates", "studio").',
  ),
  near: field(
    z.enum(LANDMARK_IDS),
    { type: 'string', enum: [...LANDMARK_IDS] },
    'Landmark to be near. "campus", "uni", "UW", "UWaterloo", "Davis Centre" -> UWATERLOO (the default campus); "Laurier", "WLU" -> LAURIER; "uptown" -> UPTOWN_WATERLOO; "downtown Kitchener", "DTK" -> DOWNTOWN_KITCHENER; "Conestoga", "Doon" -> CONESTOGA_DOON.',
  ),
  maxDistanceKm: field(
    z.number().min(LIMITS.maxDistanceKmMin).max(LIMITS.maxDistanceKmMax),
    { type: 'number', minimum: LIMITS.maxDistanceKmMin, maximum: LIMITS.maxDistanceKmMax },
    `Maximum distance from "near" in km, only when the renter states one: "within 2 km" -> 2, "10 minute walk" -> 0.8, "walking distance" -> 1.5. Null for a plain "near X" (the server uses ${DEFAULT_NEAR_KM} km).`,
  ),
  furnished: field(
    z.boolean(),
    { type: 'boolean' },
    'true if they want furnished; false only if they explicitly want unfurnished.',
  ),
  petsAllowed: field(
    z.boolean(),
    { type: 'boolean' },
    'true if they mention a pet (cat, dog) or "pet-friendly".',
  ),
  utilitiesIncluded: field(
    z.boolean(),
    { type: 'boolean' },
    'true for "utilities included", "all-inclusive", "inclusive".',
  ),
  parking: field(z.boolean(), { type: 'boolean' }, 'true if they need parking.'),
  inUnitLaundry: field(
    z.boolean(),
    { type: 'boolean' },
    'true for "in-suite laundry", "washer/dryer in unit".',
  ),
  leaseMonths: field(
    z.literal([...LEASE_TERMS]),
    { type: 'integer', enum: [...LEASE_TERMS] },
    '4 for "sublet", "4-month", "one term", "co-op term"; 8 for "8-month", "school year"; 12 for "12-month", "1 year", "full year".',
  ),
  moveInFrom: field(
    isoDate,
    { type: 'string', format: 'date' },
    'Earliest move-in date (YYYY-MM-DD) when the renter names a time. Resolve month names to the NEXT occurrence after today: "January" -> next Jan 1; "fall"/"September" -> next Sep 1; "summer"/"May" -> next May 1.',
  ),
  moveInTo: field(
    isoDate,
    { type: 'string', format: 'date' },
    'Latest move-in date (YYYY-MM-DD). For a named month, the last day of that month.',
  ),
  semanticQuery: field(
    z.string().trim().max(LIMITS.semanticQueryMaxLength),
    { type: 'string' },
    'Qualitative wishes NOT captured by other fields, as a short English phrase for semantic matching (e.g. "quiet, bright, close to groceries"). Null if nothing qualitative remains.',
  ),
  sort: field(
    z.enum(SEARCH_SORTS),
    { type: 'string', enum: [...SEARCH_SORTS] },
    '"cheapest" -> PRICE_ASC; "most expensive" -> PRICE_DESC; "closest" -> DISTANCE; "newest" -> NEWEST; otherwise null.',
  ),
} as const;

type Fields = typeof FIELDS;
export type ModelFilterField = keyof Fields;
export const MODEL_FILTER_FIELDS = Object.keys(FIELDS) as ModelFilterField[];

const shape = Object.fromEntries(MODEL_FILTER_FIELDS.map((k) => [k, FIELDS[k].zod])) as {
  [K in ModelFilterField]: Fields[K]['zod'];
};

export const ModelFilterArgsSchema = z.strictObject(shape);
export type ModelFilterArgs = z.infer<typeof ModelFilterArgsSchema>;

export const MODEL_FILTER_TOOL_NAME = 'set_listing_filters';

/** The function tool definition (OpenAI Responses API shape, minus `type`/`strict`). */
export const MODEL_FILTER_TOOL = {
  name: MODEL_FILTER_TOOL_NAME,
  description:
    'Record the structured rental-search filters implied by the renter query. Fill every field; use null when the query does not constrain it.',
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: [...MODEL_FILTER_FIELDS],
    properties: Object.fromEntries(MODEL_FILTER_FIELDS.map((k) => [k, FIELDS[k].json])),
  },
} as const;

export function emptyModelArgs(): ModelFilterArgs {
  return Object.fromEntries(MODEL_FILTER_FIELDS.map((k) => [k, null])) as ModelFilterArgs;
}

export interface SanitizedArgs {
  args: ModelFilterArgs;
  /** Field names that were invalid or unknown and therefore dropped (never passed through). */
  dropped: string[];
}

/**
 * Validates model output field by field. Anything that fails validation becomes null and is
 * reported, so one bad field never discards the rest of an otherwise good interpretation, and no
 * invalid value can ever reach the query builder.
 */
export function sanitizeModelArgs(raw: unknown): SanitizedArgs {
  const input =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const dropped = Object.keys(input).filter((k) => !(k in FIELDS));
  const out = emptyModelArgs() as Record<ModelFilterField, unknown>;

  for (const key of MODEL_FILTER_FIELDS) {
    if (!(key in input)) continue;
    const result = FIELDS[key].zod.safeParse(input[key]);
    if (result.success) out[key] = result.data;
    else dropped.push(key);
  }

  const args = out as ModelFilterArgs;
  if (
    args.minBedrooms !== null &&
    args.maxBedrooms !== null &&
    args.minBedrooms > args.maxBedrooms
  ) {
    args.maxBedrooms = null;
    dropped.push('maxBedrooms');
  }
  if (args.minRent !== null && args.maxRent !== null && args.minRent > args.maxRent) {
    args.minRent = null;
    dropped.push('minRent');
  }
  if (args.moveInFrom !== null && args.moveInTo !== null && args.moveInFrom > args.moveInTo) {
    args.moveInTo = null;
    dropped.push('moveInTo');
  }
  if (args.semanticQuery !== null && args.semanticQuery === '') args.semanticQuery = null;

  return { args: ModelFilterArgsSchema.parse(args), dropped: [...new Set(dropped)] };
}

/** Maps validated model arguments onto API filters (dollars → cents, defaults applied). */
export function modelArgsToFilters(args: ModelFilterArgs): SearchFilters {
  return {
    minBedrooms: args.minBedrooms,
    maxBedrooms: args.maxBedrooms,
    minBathrooms: args.minBathrooms,
    minRentCents: args.minRent === null ? null : args.minRent * 100,
    maxRentCents: args.maxRent === null ? null : args.maxRent * 100,
    type: args.listingType,
    near: args.near,
    maxDistanceKm: args.near === null ? null : (args.maxDistanceKm ?? DEFAULT_NEAR_KM),
    furnished: args.furnished,
    petsAllowed: args.petsAllowed,
    utilitiesIncluded: args.utilitiesIncluded,
    parking: args.parking,
    inUnitLaundry: args.inUnitLaundry,
    leaseMonths: args.leaseMonths,
    moveInFrom: args.moveInFrom,
    moveInTo: args.moveInTo,
    semanticQuery: args.semanticQuery,
    sort: args.sort === 'DISTANCE' && args.near === null ? null : args.sort,
  };
}
