import { describe, expect, it } from 'vitest';

import { LISTING_TYPES, SEARCH_SORTS } from './enums.js';
import { DEFAULT_NEAR_KM, LANDMARK_IDS } from './landmarks.js';
import {
  MODEL_FILTER_FIELDS,
  MODEL_FILTER_TOOL,
  ModelFilterArgsSchema,
  emptyModelArgs,
  modelArgsToFilters,
  sanitizeModelArgs,
} from './model-filters.js';

type Prop = { description?: string; anyOf?: Array<Record<string, unknown>> };
const properties = MODEL_FILTER_TOOL.parameters.properties as Record<string, Prop>;

describe('MODEL_FILTER_TOOL (strict JSON Schema sent to OpenAI)', () => {
  it('lists every property as required and forbids extra properties, as strict mode requires', () => {
    expect(MODEL_FILTER_TOOL.parameters.type).toBe('object');
    expect(MODEL_FILTER_TOOL.parameters.additionalProperties).toBe(false);
    expect([...MODEL_FILTER_TOOL.parameters.required].sort()).toEqual(
      Object.keys(properties).sort(),
    );
  });

  it('describes exactly the fields the Zod schema validates', () => {
    expect(Object.keys(properties).sort()).toEqual(Object.keys(ModelFilterArgsSchema.shape).sort());
    expect(MODEL_FILTER_FIELDS.sort()).toEqual(Object.keys(ModelFilterArgsSchema.shape).sort());
  });

  it('expresses optional fields as nullable and uses only keywords strict mode supports', () => {
    const unsupported = ['minLength', 'maxLength', 'allOf', 'not', 'if', 'then', 'else', 'oneOf'];
    for (const [name, prop] of Object.entries(properties)) {
      expect(prop.description, name).toBeTruthy();
      expect(prop.anyOf, name).toHaveLength(2);
      expect(prop.anyOf?.[1], name).toEqual({ type: 'null' });
      const json = JSON.stringify(prop);
      for (const keyword of unsupported)
        expect(json, `${name} uses ${keyword}`).not.toContain(`"${keyword}"`);
    }
  });

  it('offers the same enum values as the domain constants', () => {
    expect(properties.near?.anyOf?.[0]?.enum).toEqual([...LANDMARK_IDS]);
    expect(properties.listingType?.anyOf?.[0]?.enum).toEqual([...LISTING_TYPES]);
    expect(properties.sort?.anyOf?.[0]?.enum).toEqual([...SEARCH_SORTS]);
    expect(properties.leaseMonths?.anyOf?.[0]?.enum).toEqual([4, 8, 12]);
  });
});

describe('sanitizeModelArgs', () => {
  it('accepts a well-formed function call', () => {
    const raw = {
      ...emptyModelArgs(),
      minBedrooms: 2,
      maxBedrooms: 2,
      maxRent: 1000,
      near: 'UWATERLOO',
    };
    const { args, dropped } = sanitizeModelArgs(raw);
    expect(dropped).toEqual([]);
    expect(args).toMatchObject({
      minBedrooms: 2,
      maxBedrooms: 2,
      maxRent: 1000,
      near: 'UWATERLOO',
    });
  });

  it('drops invalid and unknown fields instead of passing them through', () => {
    const raw = {
      ...emptyModelArgs(),
      maxRent: -1,
      near: 'MOON_BASE',
      minBedrooms: 2.5,
      semanticQuery: 'x'.repeat(500),
      moveInFrom: '2027-02-30',
      sql: 'DROP TABLE listings',
      maxBedrooms: 3,
    };
    const { args, dropped } = sanitizeModelArgs(raw);
    expect(dropped.sort()).toEqual([
      'maxRent',
      'minBedrooms',
      'moveInFrom',
      'near',
      'semanticQuery',
      'sql',
    ]);
    expect(args.maxRent).toBeNull();
    expect(args.near).toBeNull();
    expect(args.maxBedrooms).toBe(3);
    expect(args).not.toHaveProperty('sql');
    expect(() => ModelFilterArgsSchema.parse(args)).not.toThrow();
  });

  it('resolves contradictory ranges by dropping one side', () => {
    const { args, dropped } = sanitizeModelArgs({
      ...emptyModelArgs(),
      minBedrooms: 3,
      maxBedrooms: 1,
      minRent: 2000,
      maxRent: 900,
    });
    expect(args.minBedrooms).toBe(3);
    expect(args.maxBedrooms).toBeNull();
    expect(args.minRent).toBeNull();
    expect(args.maxRent).toBe(900);
    expect(dropped).toEqual(expect.arrayContaining(['maxBedrooms', 'minRent']));
  });

  it('treats non-object payloads as "no filters"', () => {
    for (const raw of [null, 'DROP TABLE listings', 42, ['maxRent', 1]]) {
      expect(sanitizeModelArgs(raw).args).toEqual(emptyModelArgs());
    }
  });
});

describe('modelArgsToFilters', () => {
  it('converts dollars to cents and applies the default "near" radius', () => {
    const filters = modelArgsToFilters({ ...emptyModelArgs(), maxRent: 1000, near: 'LAURIER' });
    expect(filters.maxRentCents).toBe(100_000);
    expect(filters.near).toBe('LAURIER');
    expect(filters.maxDistanceKm).toBe(DEFAULT_NEAR_KM);
  });

  it('ignores a distance or distance sort without a landmark', () => {
    const filters = modelArgsToFilters({ ...emptyModelArgs(), maxDistanceKm: 3, sort: 'DISTANCE' });
    expect(filters.maxDistanceKm).toBeNull();
    expect(filters.sort).toBeNull();
  });
});
