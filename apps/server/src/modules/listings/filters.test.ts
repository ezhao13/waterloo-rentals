import { EMPTY_FILTERS, haversineKm, LANDMARKS, type SearchFilters } from '@wr/shared';
import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
} from 'kysely';
import { describe, expect, it } from 'vitest';

import type { Database } from '../../db/types.js';
import { rankListings } from '../search/ranking.js';
import { distanceKmSql, hardFiltersSql, keywordMatchSql } from './filters.js';

// Compiles queries without a database.
const db = new Kysely<Database>({
  dialect: {
    createAdapter: () => new PostgresAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (k) => new PostgresIntrospector(k),
    createQueryCompiler: () => new PostgresQueryCompiler(),
  },
});

it('binds search words, embedding model and vector separately from the ranking SQL', () => {
  const words = "a room by Pat's café";
  const query = rankListings(
    db,
    { ...EMPTY_FILTERS, maxRentCents: 105000 },
    [0.25, 0.75],
    'model-for-test',
    words,
  ).compile();
  for (const value of [words, 'model-for-test', '[0.25,0.75]', 105000]) {
    expect(query.parameters).toContain(value);
    expect(query.sql).not.toContain(String(value));
  }
});

function compile(filters: Partial<SearchFilters>) {
  const where = hardFiltersSql({ ...EMPTY_FILTERS, ...filters });
  let query = db.selectFrom('listings as l').select('l.id');
  if (where) query = query.where(where);
  return query.compile();
}

const EVERY_FILTER: SearchFilters = {
  minBedrooms: 2,
  maxBedrooms: 3,
  minBathrooms: 1.5,
  minRentCents: 50_000,
  maxRentCents: 123_456,
  type: 'ENTIRE_PLACE',
  near: 'UWATERLOO',
  maxDistanceKm: 1.75,
  furnished: true,
  petsAllowed: false,
  utilitiesIncluded: true,
  parking: false,
  inUnitLaundry: true,
  leaseMonths: 8,
  moveInFrom: '2027-01-01',
  moveInTo: '2027-09-01',
  semanticQuery: 'quiet; DROP TABLE listings; --',
  sort: 'PRICE_ASC',
};

describe('hardFiltersSql', () => {
  it('constrains nothing when no filter is set', () => {
    expect(hardFiltersSql(EMPTY_FILTERS)).toBeNull();
  });

  it('sends every value as a bound parameter, never as SQL text', () => {
    const { sql, parameters } = compile(EVERY_FILTER);
    for (const value of [
      '123456',
      '50000',
      '1.75',
      '1.5',
      'ENTIRE_PLACE',
      'IN_UNIT',
      '2027-01-01',
      '2027-09-01',
      String(LANDMARKS.UWATERLOO.lat),
    ]) {
      expect(sql).not.toContain(value);
    }
    expect(parameters).toEqual(
      expect.arrayContaining([2, 3, 1.5, 50_000, 123_456, 'ENTIRE_PLACE', 'IN_UNIT', 8, 1.75]),
    );
    expect(parameters).toEqual(expect.arrayContaining(['2027-01-01', '2027-09-01', true, false]));
  });

  it('never puts the free-text semantic query into the SQL at all', () => {
    const { sql, parameters } = compile(EVERY_FILTER);
    expect(sql).not.toContain('DROP');
    expect(parameters).not.toContain(EVERY_FILTER.semanticQuery);
  });

  it('turns each filter into the matching comparison', () => {
    const cases: [Partial<SearchFilters>, RegExp][] = [
      [{ minBedrooms: 2 }, /"l"\."bedrooms" >= \$1/],
      [{ maxRentCents: 99_000 }, /"l"\."rent_cents" <= \$1/],
      [{ inUnitLaundry: true }, /"l"\."laundry" = \$1/],
      [{ inUnitLaundry: false }, /"l"\."laundry" <> \$1/],
      [{ moveInTo: '2027-01-01' }, /"l"\."available_from" <= \$1/],
      [{ near: 'LAURIER', maxDistanceKm: 2 }, /asin\(.*\) <= \$\d+/s],
    ];
    for (const [filters, pattern] of cases) {
      expect(compile(filters).sql).toMatch(pattern);
    }
  });

  it('ignores a landmark without a distance (normalizeFilters always supplies one)', () => {
    expect(hardFiltersSql({ ...EMPTY_FILTERS, near: 'LAURIER' })).toBeNull();
  });
});

describe('keywordMatchSql', () => {
  it('binds the text as a parameter', () => {
    const text = "quiet'); DROP TABLE listings; --";
    const { sql, parameters } = db
      .selectFrom('listings as l')
      .select('l.id')
      .where(keywordMatchSql(text))
      .compile();
    expect(sql).not.toContain('DROP');
    expect(sql).toMatch(/websearch_to_tsquery\('english', \$1\)/);
    expect(parameters).toEqual([text, text]);
  });
});

describe('distanceKmSql', () => {
  it('binds the landmark coordinates as parameters', () => {
    const { sql, parameters } = db
      .selectFrom('listings as l')
      .select(distanceKmSql('UPTOWN_WATERLOO').as('km'))
      .compile();
    expect(sql).not.toContain(String(LANDMARKS.UPTOWN_WATERLOO.lng));
    expect(parameters).toEqual(
      expect.arrayContaining([LANDMARKS.UPTOWN_WATERLOO.lat, LANDMARKS.UPTOWN_WATERLOO.lng]),
    );
  });

  it('is the same formula as the shared haversineKm', () => {
    // A spot check of the shared function the SQL mirrors; the integration test
    // compares the database's answer with it for real rows.
    const km = haversineKm(LANDMARKS.UWATERLOO, LANDMARKS.LAURIER);
    expect(km).toBeGreaterThan(1);
    expect(km).toBeLessThan(2);
  });
});
