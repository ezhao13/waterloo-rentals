import { describe, expect, it } from 'vitest';

import {
  AVAILABILITY_TEXT,
  describeListingType,
  formatBathrooms,
  formatInstantDate,
  formatKm,
  formatLeaseLength,
  formatRent,
  formatWalk,
  listingFeatures,
  keepDatesWhole,
} from './listing-format';

describe('describeListingType', () => {
  it('names private rooms by the place they are in', () => {
    expect(describeListingType({ type: 'PRIVATE_ROOM', propertyKind: 'HOUSE', bedrooms: 5 })).toBe(
      'Private room in a 5-bedroom house',
    );
    expect(
      describeListingType({ type: 'PRIVATE_ROOM', propertyKind: 'BASEMENT', bedrooms: 8 }),
    ).toBe('Private room in an 8-bedroom basement apartment');
  });

  it('names whole places by bedrooms, and studios by kind', () => {
    expect(
      describeListingType({ type: 'ENTIRE_PLACE', propertyKind: 'APARTMENT', bedrooms: 2 }),
    ).toBe('2-bedroom apartment');
    expect(describeListingType({ type: 'ENTIRE_PLACE', propertyKind: 'CONDO', bedrooms: 0 })).toBe(
      'Studio condo',
    );
    expect(
      describeListingType({ type: 'ENTIRE_PLACE', propertyKind: 'BASEMENT', bedrooms: 0 }),
    ).toBe('Basement studio');
    expect(
      describeListingType({ type: 'ENTIRE_PLACE', propertyKind: 'TOWNHOUSE', bedrooms: 0 }),
    ).toBe('Studio in a townhouse');
  });
});

describe('small formatters', () => {
  it('format bathrooms, rent, lease, distance and walking time', () => {
    expect([0.5, 1, 1.5, 2].map(formatBathrooms)).toEqual([
      'Half bath',
      '1 bath',
      '1.5 baths',
      '2 baths',
    ]);
    expect(formatRent(98_000)).toBe('$980');
    expect(formatLeaseLength(8)).toBe('8-month lease');
    expect([0.94, 9.96, 14.94].map(formatKm)).toEqual(['0.9 km', '10.0 km', '15 km']);
    expect([12, 60, 61].map(formatWalk)).toEqual(['12 min walk', '60 min walk', null]);
  });

  it('dates an instant in Waterloo time, not UTC', () => {
    // 02:00 UTC on Nov 13 is still the evening of Nov 12 in Waterloo.
    expect(formatInstantDate('2026-11-13T02:00:00Z')).toBe('Nov 12, 2026');
  });
});

describe('listingFeatures', () => {
  it('lists only what the place has, most decisive first', () => {
    expect(
      listingFeatures({
        furnished: true,
        utilitiesIncluded: false,
        laundry: 'IN_UNIT',
        parking: true,
        petsAllowed: false,
      }),
    ).toEqual(['Furnished', 'In-suite laundry', 'Parking']);
    expect(
      listingFeatures({
        furnished: false,
        utilitiesIncluded: false,
        laundry: 'IN_BUILDING',
        parking: false,
        petsAllowed: false,
      }),
    ).toEqual([]);
  });
});

describe('AVAILABILITY_TEXT', () => {
  it('explains a hold in terms of the real hold length', () => {
    expect(AVAILABILITY_TEXT.ON_HOLD.detail).toContain('35 minutes');
    expect(AVAILABILITY_TEXT.RESERVED.label).toBe('Reserved');
  });
});

describe('keepDatesWhole', () => {
  it('joins the words of each date but leaves the dash breakable on both sides', () => {
    const text = keepDatesWhole('Sep 1, 2027 – Apr 30, 2028');
    const nbsp = String.fromCharCode(0xa0);
    expect(text).toBe(`Sep${nbsp}1,${nbsp}2027 – Apr${nbsp}30,${nbsp}2028`);
  });
});
