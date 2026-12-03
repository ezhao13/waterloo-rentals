import {
  haversineKm,
  LANDMARKS,
  leaseEndExclusive,
  ListingInputSchema,
  NEIGHBOURHOOD_IDS,
} from '@wr/shared';
import { describe, expect, it } from 'vitest';

import { approximateLocation } from '../../modules/listings/location.js';
import { DEMO_LANDLORDS, DEMO_LISTINGS, DEMO_TENANTS, demoEmail } from './data.js';
import { demoListingId, termStartFor } from './seed.js';

const TODAY = '2026-12-03';

const pinOf = (key: string, neighbourhood: string) =>
  approximateLocation(neighbourhood, demoListingId(key));

describe('demo listings', () => {
  it('are about fifty, with unique keys, ids and titles', () => {
    expect(DEMO_LISTINGS.length).toBeGreaterThanOrEqual(45);
    for (const values of [
      DEMO_LISTINGS.map((l) => l.key),
      DEMO_LISTINGS.map((l) => demoListingId(l.key)),
      DEMO_LISTINGS.map((l) => l.title),
    ]) {
      expect(new Set(values).size).toBe(DEMO_LISTINGS.length);
    }
  });

  it('pass the same validation as the listing editor', () => {
    for (const l of DEMO_LISTINGS) {
      const input = {
        title: l.title,
        description: l.description,
        type: l.type,
        propertyKind: l.propertyKind,
        bedrooms: l.bedrooms,
        bathrooms: l.bathrooms,
        rentCents: l.rent * 100,
        depositCents: l.deposit * 100,
        availableFrom: termStartFor(l.starts, TODAY),
        leaseMonths: l.leaseMonths,
        furnished: l.furnished,
        petsAllowed: l.petsAllowed,
        utilitiesIncluded: l.utilitiesIncluded,
        parking: l.parking,
        laundry: l.laundry,
        neighbourhood: l.neighbourhood,
        street: l.street,
      };
      const result = ListingInputSchema.safeParse(input);
      expect({ key: l.key, issues: result.error?.issues ?? [] }).toEqual({
        key: l.key,
        issues: [],
      });
    }
  });

  it('cover every neighbourhood, landlord and demo tenant', () => {
    expect(new Set(DEMO_LISTINGS.map((l) => l.neighbourhood))).toEqual(new Set(NEIGHBOURHOOD_IDS));
    expect(new Set(DEMO_LISTINGS.map((l) => l.landlord))).toEqual(
      new Set(Object.keys(DEMO_LANDLORDS)),
    );
    expect(new Set(DEMO_LISTINGS.flatMap((l) => l.reservedBy ?? []))).toEqual(
      new Set(Object.keys(DEMO_TENANTS)),
    );
  });

  it('say the same thing in words as in their fields', () => {
    for (const l of DEMO_LISTINGS) {
      const text = `${l.title}. ${l.description}`;
      const says = (pattern: RegExp) => pattern.test(text);
      const facts = {
        furnished: l.furnished,
        pets: l.petsAllowed,
        utilities: l.utilitiesIncluded,
        parking: l.parking,
        inSuiteLaundry: l.laundry === 'IN_UNIT',
      };
      const claims = {
        furnished: says(/\bfurnished\b/i)
          ? true
          : says(/\bunfurnished\b/i)
            ? false
            : facts.furnished,
        pets: says(/pets? welcome|pet-friendly|cats (and dogs )?(are )?welcome|small pets/i)
          ? true
          : facts.pets,
        utilities: says(/utilities (and internet )?included/i)
          ? true
          : says(/tenants pay (hydro|utilities)|hydro is extra/i)
            ? false
            : facts.utilities,
        parking: says(/parking|garage|driveway/i),
        inSuiteLaundry: says(/in-suite laundry/i)
          ? true
          : says(/shared laundry|laundry (is )?in the building/i)
            ? false
            : facts.inSuiteLaundry,
      };
      expect({ key: l.key, ...claims }).toEqual({ key: l.key, ...facts });
      // Pets are only allowed where the text says so.
      if (l.petsAllowed)
        expect({ key: l.key, says: says(/pet|cats/i) }).toEqual({ key: l.key, says: true });

      const BEDROOM_WORDS: [RegExp, number][] = [
        [/\b(studio|bachelor)\b/i, 0],
        [/\bone-bedroom\b/i, 1],
        [/\btwo-bed(room)?\b/i, 2],
        [/\bthree-bedroom\b/i, 3],
        [/\bfour-bedroom\b/i, 4],
        [/\bfive-bedroom\b/i, 5],
        [/\bsix-bedroom\b/i, 6],
      ];
      for (const [pattern, bedrooms] of BEDROOM_WORDS) {
        if (pattern.test(l.title))
          expect({ key: l.key, bedrooms: l.bedrooms }).toEqual({ key: l.key, bedrooms });
      }
      if (/summer|spring/i.test(l.title)) {
        expect({ key: l.key, starts: l.starts, months: l.leaseMonths }).toEqual({
          key: l.key,
          starts: 'MAY',
          months: 4,
        });
      }
      if (/winter/i.test(l.title))
        expect({ key: l.key, starts: l.starts }).toEqual({ key: l.key, starts: 'JAN' });
    }
  });

  it('give the example searches real answers', () => {
    const near =
      (landmark: keyof typeof LANDMARKS, km: number) => (l: (typeof DEMO_LISTINGS)[number]) =>
        haversineKm(pinOf(l.key, l.neighbourhood), LANDMARKS[landmark]) <= km;
    // "2-bed under $1000 near campus" → bedrooms 2, rent ≤ $1000, within 1.5 km of UW.
    const twoBedUnder1000 = DEMO_LISTINGS.filter(
      (l) => l.bedrooms === 2 && l.rent <= 1000 && near('UWATERLOO', 1.5)(l),
    );
    expect(twoBedUnder1000.length).toBeGreaterThanOrEqual(2);
    expect(DEMO_LISTINGS.filter(near('CONESTOGA_DOON', 1.5)).length).toBeGreaterThanOrEqual(2);
    expect(DEMO_LISTINGS.filter(near('LAURIER', 1)).length).toBeGreaterThanOrEqual(5);
    expect(DEMO_LISTINGS.filter((l) => l.type === 'PRIVATE_ROOM').length).toBeGreaterThanOrEqual(
      10,
    );
  });

  it('use landlord and tenant emails nobody can receive mail at', () => {
    expect(demoEmail('landlord', 'raman')).toMatch(/\.invalid$/);
    expect(demoEmail('tenant', 'lee')).toMatch(/\.invalid$/);
  });
});

describe('termStartFor', () => {
  it('finds the next start of that term on or after today', () => {
    expect(termStartFor('JAN', '2026-12-03')).toBe('2027-01-01');
    expect(termStartFor('MAY', '2026-12-03')).toBe('2027-05-01');
    expect(termStartFor('SEP', '2026-12-03')).toBe('2027-09-01');
    expect(termStartFor('JAN', '2027-01-01')).toBe('2027-01-01');
    expect(termStartFor('JAN', '2027-01-02')).toBe('2028-01-01');
    expect(termStartFor('SEP', '2027-09-02')).toBe('2028-09-01');
  });

  it('keeps every demo lease within a year and a half of today', () => {
    for (const l of DEMO_LISTINGS) {
      const end = leaseEndExclusive(termStartFor(l.starts, TODAY), l.leaseMonths);
      expect(end <= '2028-09-01').toBe(true);
    }
  });
});

describe('demoListingId', () => {
  it('is a stable, well-formed version 8 UUID', () => {
    const id = demoListingId('northdale-lester-room');
    expect(id).toBe(demoListingId('northdale-lester-room'));
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(demoListingId('another-key')).not.toBe(id);
  });
});
