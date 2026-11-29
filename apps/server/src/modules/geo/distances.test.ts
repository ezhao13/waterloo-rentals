import { LANDMARK_IDS, findNeighbourhood } from '@wr/shared';
import { describe, expect, it } from 'vitest';

import { landmarkDistances } from './distances.js';

describe('landmarkDistances', () => {
  it('covers every landmark once, nearest first', () => {
    const northdale = findNeighbourhood('northdale');
    if (!northdale) throw new Error('fixture missing');
    const result = landmarkDistances(northdale);

    expect(result.map((d) => d.landmark.id).sort()).toEqual([...LANDMARK_IDS].sort());
    const kms = result.map((d) => d.km);
    expect(kms).toEqual([...kms].sort((a, b) => a - b));
    // Northdale sits between the two universities; Doon is across the region.
    expect(result[0]?.landmark.id).toMatch(/^(UWATERLOO|LAURIER)$/);
    expect(result.at(-1)?.landmark.id).toBe('CONESTOGA_DOON');
  });

  it('rounds to metres and derives walking time from distance', () => {
    const [nearest] = landmarkDistances({ lat: 43.4723, lng: -80.5449 });
    expect(nearest).toMatchObject({ km: 0, walkMinutes: 1 });
    for (const d of landmarkDistances({ lat: 43.45, lng: -80.5 })) {
      expect(Number.isInteger(d.km * 1000)).toBe(true);
      expect(d.walkMinutes).toBe(Math.max(1, Math.round((d.km / 4.8) * 60)));
    }
  });
});
