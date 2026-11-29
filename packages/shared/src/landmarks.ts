/**
 * Places renters search relative to ("near campus"). The model may only choose one of these ids;
 * coordinates live here on the server side, so model output never supplies a location.
 */
export const LANDMARK_IDS = [
  'UWATERLOO',
  'LAURIER',
  'UPTOWN_WATERLOO',
  'DOWNTOWN_KITCHENER',
  'CONESTOGA_DOON',
] as const;
export type LandmarkId = (typeof LANDMARK_IDS)[number];

export interface Landmark {
  readonly id: LandmarkId;
  readonly name: string;
  readonly shortName: string;
  readonly lat: number;
  readonly lng: number;
  /** Phrases a renter might use; fed to the model as guidance and used by the keyword fallback. */
  readonly aliases: readonly string[];
}

export const LANDMARKS: Readonly<Record<LandmarkId, Landmark>> = {
  UWATERLOO: {
    id: 'UWATERLOO',
    name: 'University of Waterloo',
    shortName: 'UW',
    lat: 43.4723,
    lng: -80.5449,
    aliases: [
      'campus',
      'uw',
      'uwaterloo',
      'waterloo university',
      'university of waterloo',
      'davis centre',
      'slc',
      'uni',
    ],
  },
  LAURIER: {
    id: 'LAURIER',
    name: 'Wilfrid Laurier University',
    shortName: 'Laurier',
    lat: 43.4738,
    lng: -80.5275,
    aliases: ['laurier', 'wlu', 'wilfrid laurier'],
  },
  UPTOWN_WATERLOO: {
    id: 'UPTOWN_WATERLOO',
    name: 'Uptown Waterloo',
    shortName: 'Uptown',
    lat: 43.4651,
    lng: -80.5225,
    aliases: ['uptown', 'uptown waterloo', 'waterloo town square'],
  },
  DOWNTOWN_KITCHENER: {
    id: 'DOWNTOWN_KITCHENER',
    name: 'Downtown Kitchener',
    shortName: 'DTK',
    lat: 43.4509,
    lng: -80.4925,
    aliases: ['downtown kitchener', 'dtk', 'kitchener'],
  },
  CONESTOGA_DOON: {
    id: 'CONESTOGA_DOON',
    name: 'Conestoga College (Doon)',
    shortName: 'Conestoga',
    lat: 43.3897,
    lng: -80.4038,
    aliases: ['conestoga', 'doon', 'conestoga college'],
  },
};

/** "Near X" without a stated distance. Roughly a 20-minute walk. */
export const DEFAULT_NEAR_KM = 1.5;

/** Average walking speed used to turn distances into "N min walk". */
export const WALKING_KM_PER_HOUR = 4.8;

export function walkMinutes(km: number): number {
  return Math.max(1, Math.round((km / WALKING_KM_PER_HOUR) * 60));
}

/** Great-circle distance in km (used for display and tests; search computes it in SQL). */
export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
