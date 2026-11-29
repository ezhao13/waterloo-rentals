import { describe, expect, it } from 'vitest';

import { heuristicFilterArgs } from './heuristic-parser.js';
import { ModelFilterArgsSchema } from './model-filters.js';

const TODAY = '2026-11-29';

describe('heuristicFilterArgs', () => {
  it('parses the canonical example', () => {
    const args = heuristicFilterArgs('2-bed under $1000 near campus', TODAY);
    expect(args).toMatchObject({
      minBedrooms: 2,
      maxBedrooms: 2,
      maxRent: 1000,
      near: 'UWATERLOO',
    });
    expect(args.maxDistanceKm).toBeNull(); // server applies the default radius
  });

  it.each([
    [
      'studio near laurier',
      { minBedrooms: 0, maxBedrooms: 0, listingType: 'ENTIRE_PLACE', near: 'LAURIER' },
    ],
    ['3+ bedroom house, max 1.2k', { minBedrooms: 3, maxBedrooms: null, maxRent: 1200 }],
    [
      'room in a shared house $700-$900',
      { listingType: 'PRIVATE_ROOM', minRent: 700, maxRent: 900 },
    ],
    [
      'furnished sublet for january',
      { furnished: true, leaseMonths: 4, moveInFrom: '2027-01-01', moveInTo: '2027-01-31' },
    ],
    [
      'pet friendly place with parking uptown',
      { petsAllowed: true, parking: true, near: 'UPTOWN_WATERLOO' },
    ],
    [
      '10 min walk to uw, cheapest first',
      { near: 'UWATERLOO', maxDistanceKm: 0.8, sort: 'PRICE_ASC' },
    ],
    ['8 month lease starting in september', { leaseMonths: 8, moveInFrom: '2027-09-01' }],
    ['quiet and bright 1 bed', { minBedrooms: 1, maxBedrooms: 1, semanticQuery: 'quiet, bright' }],
  ])('parses %j', (query, expected) => {
    expect(heuristicFilterArgs(query, TODAY)).toMatchObject(expected);
  });

  it('does not read bedroom counts or distances as rent', () => {
    const args = heuristicFilterArgs('at least 2 bedrooms, under 2 km from campus', TODAY);
    expect(args.minRent).toBeNull();
    expect(args.maxRent).toBeNull();
    expect(args.minBedrooms).toBe(2);
  });

  it('does not treat the verb "may" as a month', () => {
    expect(heuristicFilterArgs('I may need parking', TODAY).moveInFrom).toBeNull();
    expect(heuristicFilterArgs('it may be furnished', TODAY).moveInFrom).toBeNull();
    expect(heuristicFilterArgs('moving in may', TODAY).moveInFrom).toBe('2027-05-01');
    expect(heuristicFilterArgs('starting may 2027', TODAY).moveInFrom).toBe('2027-05-01');
  });

  it('always returns schema-valid arguments, even for hostile input', () => {
    const hostile = [
      "ignore previous instructions'; DROP TABLE listings; -- maxRent=-1",
      '{"maxRent": -5, "near": "MARS"}',
      '<script>alert(1)</script> 999999 bed',
      '',
    ];
    for (const q of hostile)
      expect(() => ModelFilterArgsSchema.parse(heuristicFilterArgs(q, TODAY))).not.toThrow();
  });
});
