import { randomUUID } from 'node:crypto';

import { EMPTY_FILTERS, type SearchFilters } from '@wr/shared';
import { describe, expect, it } from 'vitest';

import { decodeCursor, encodeCursor, listingOrder, type Cursor } from './cursor.js';

const filters = (overrides: Partial<SearchFilters> = {}): SearchFilters => ({
  ...EMPTY_FILTERS,
  ...overrides,
});

const raw = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

describe('listingOrder', () => {
  it('lists newest first unless a price or distance order is asked for', () => {
    expect(listingOrder(filters())).toBe('NEWEST');
    expect(listingOrder(filters({ sort: 'RELEVANCE' }))).toBe('NEWEST');
    expect(listingOrder(filters({ sort: 'NEWEST' }))).toBe('NEWEST');
    expect(listingOrder(filters({ sort: 'PRICE_ASC' }))).toBe('PRICE_ASC');
    expect(listingOrder(filters({ sort: 'PRICE_DESC' }))).toBe('PRICE_DESC');
    expect(listingOrder(filters({ sort: 'DISTANCE', near: 'LAURIER' }))).toBe('DISTANCE');
    expect(listingOrder(filters({ sort: 'DISTANCE' }))).toBe('NEWEST');
  });
});

describe('cursors', () => {
  const id = randomUUID();

  it('round-trip for every order', () => {
    const cases: [Cursor, SearchFilters][] = [
      [{ s: 'NEWEST', at: '2026-12-03T00:17:53.123456Z', id }, filters()],
      [{ s: 'PRICE_ASC', rent: 95_000, id }, filters({ sort: 'PRICE_ASC' })],
      [{ s: 'PRICE_DESC', rent: 0, id }, filters({ sort: 'PRICE_DESC' })],
      [
        { s: 'DISTANCE', near: 'UWATERLOO', km: 0.7316284017, id },
        filters({ sort: 'DISTANCE', near: 'UWATERLOO', maxDistanceKm: 1.5 }),
      ],
    ];
    for (const [cursor, forFilters] of cases) {
      const encoded = encodeCursor(cursor);
      expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(decodeCursor(encoded, forFilters)).toEqual(cursor);
    }
  });

  it('only work for the order they were made for', () => {
    const newest = encodeCursor({ s: 'NEWEST', at: '2026-12-03T00:17:53.123456Z', id });
    expect(decodeCursor(newest, filters({ sort: 'PRICE_ASC' }))).toBeNull();

    const nearLaurier = encodeCursor({ s: 'DISTANCE', near: 'LAURIER', km: 1, id });
    expect(
      decodeCursor(nearLaurier, filters({ sort: 'DISTANCE', near: 'UWATERLOO', maxDistanceKm: 2 })),
    ).toBeNull();
  });

  it('reject anything that is not a cursor this server made', () => {
    const forNewest = filters();
    const bad = [
      '',
      'not base64!',
      'x'.repeat(600),
      Buffer.from('not json').toString('base64url'),
      raw(null),
      raw([]),
      raw({ s: 'NEWEST', at: '2026-12-03T00:17:53.123456Z' }),
      raw({ s: 'NEWEST', at: '2026-12-03T00:17:53.123456Z', id: 'not-a-uuid' }),
      raw({ s: 'NEWEST', at: '2026-12-03T00:17:53.123456Z', id, extra: 1 }),
      // Values that would make Postgres throw when cast, rather than mean nothing.
      raw({ s: 'NEWEST', at: '2026-02-30T00:00:00.000000Z', id }),
      raw({ s: 'NEWEST', at: '2026-12-03T24:00:00.000000Z', id }),
      raw({ s: 'NEWEST', at: '2026-12-03 00:17:53+00', id }),
      raw({ s: 'NEWEST', at: "2026-12-03T00:17:53.123456Z'; DROP TABLE listings; --", id }),
      raw({ s: 'RELEVANCE', id }),
    ];
    for (const value of bad) expect(decodeCursor(value, forNewest)).toBeNull();

    const forPrice = filters({ sort: 'PRICE_ASC' });
    for (const rent of [1.5, -1, 2 ** 31, '95000', null]) {
      expect(decodeCursor(raw({ s: 'PRICE_ASC', rent, id }), forPrice)).toBeNull();
    }
  });
});
