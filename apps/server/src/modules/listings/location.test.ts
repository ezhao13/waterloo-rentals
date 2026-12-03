import { randomUUID } from 'node:crypto';

import { findNeighbourhood, haversineKm, NEIGHBOURHOODS, REGION_BOUNDS } from '@wr/shared';
import { describe, expect, it } from 'vitest';

import { approximateLocation, OFFSET_METRES } from './location.js';

describe('approximateLocation', () => {
  it('is the same every time for the same listing and neighbourhood', () => {
    const id = randomUUID();
    expect(approximateLocation('northdale', id)).toEqual(approximateLocation('northdale', id));
  });

  it('puts different listings at different points near the centre', () => {
    const centre = findNeighbourhood('uptown')!;
    const points = Array.from({ length: 200 }, (_, i) => approximateLocation('uptown', `l-${i}`));
    // Rounding to four decimals moves a point by up to about 7 m.
    for (const point of points) {
      const metres = haversineKm(point, centre) * 1000;
      expect(metres).toBeGreaterThanOrEqual(OFFSET_METRES.min - 10);
      expect(metres).toBeLessThanOrEqual(OFFSET_METRES.max + 10);
    }
    const distinct = new Set(points.map((p) => `${p.lat},${p.lng}`)).size;
    expect(distinct).toBeGreaterThan(190);
  });

  it('stays inside Waterloo Region for every neighbourhood', () => {
    for (const { id } of NEIGHBOURHOODS) {
      for (let i = 0; i < 50; i += 1) {
        const { lat, lng } = approximateLocation(id, `l-${i}`);
        expect(lat).toBeGreaterThanOrEqual(REGION_BOUNDS.minLat);
        expect(lat).toBeLessThanOrEqual(REGION_BOUNDS.maxLat);
        expect(lng).toBeGreaterThanOrEqual(REGION_BOUNDS.minLng);
        expect(lng).toBeLessThanOrEqual(REGION_BOUNDS.maxLng);
      }
    }
  });

  it('rounds to about ten metres, so the stored point claims no false precision', () => {
    const { lat, lng } = approximateLocation('doon', randomUUID());
    expect(lat).toBe(Number(lat.toFixed(4)));
    expect(lng).toBe(Number(lng.toFixed(4)));
  });

  it('refuses an unknown neighbourhood', () => {
    expect(() => approximateLocation('atlantis', randomUUID())).toThrow(/unknown neighbourhood/);
  });
});
