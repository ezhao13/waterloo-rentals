/**
 * Neighbourhoods a landlord can pick. Listings show an approximate location only: the server
 * places a listing at its neighbourhood's centre plus a small deterministic offset.
 */
export const NEIGHBOURHOODS = [
  { id: 'northdale', name: 'Northdale', city: 'Waterloo', lat: 43.4757, lng: -80.5333 },
  { id: 'uptown', name: 'Uptown Waterloo', city: 'Waterloo', lat: 43.4655, lng: -80.5228 },
  {
    id: 'macgregor-albert',
    name: 'MacGregor–Albert',
    city: 'Waterloo',
    lat: 43.4688,
    lng: -80.5262,
  },
  { id: 'mary-allen', name: 'Mary–Allen', city: 'Waterloo', lat: 43.4588, lng: -80.5175 },
  { id: 'lakeshore', name: 'Lakeshore', city: 'Waterloo', lat: 43.4885, lng: -80.5285 },
  { id: 'albert-mccormick', name: 'Albert McCormick', city: 'Waterloo', lat: 43.493, lng: -80.537 },
  { id: 'lincoln-village', name: 'Lincoln Village', city: 'Waterloo', lat: 43.4795, lng: -80.5095 },
  { id: 'beechwood', name: 'Beechwood', city: 'Waterloo', lat: 43.464, lng: -80.5635 },
  { id: 'columbia-hills', name: 'Columbia Hills', city: 'Waterloo', lat: 43.4835, lng: -80.5745 },
  { id: 'laurelwood', name: 'Laurelwood', city: 'Waterloo', lat: 43.4725, lng: -80.5905 },
  { id: 'westvale', name: 'Westvale', city: 'Waterloo', lat: 43.4465, lng: -80.566 },
  {
    id: 'downtown-kitchener',
    name: 'Downtown Kitchener',
    city: 'Kitchener',
    lat: 43.4508,
    lng: -80.492,
  },
  { id: 'victoria-park', name: 'Victoria Park', city: 'Kitchener', lat: 43.447, lng: -80.4995 },
  { id: 'belmont-village', name: 'Belmont Village', city: 'Kitchener', lat: 43.4392, lng: -80.504 },
  { id: 'doon', name: 'Doon', city: 'Kitchener', lat: 43.3965, lng: -80.4155 },
] as const;

export type Neighbourhood = (typeof NEIGHBOURHOODS)[number];
export type NeighbourhoodId = Neighbourhood['id'];

export const NEIGHBOURHOOD_IDS = NEIGHBOURHOODS.map((n) => n.id) as [
  NeighbourhoodId,
  ...NeighbourhoodId[],
];

export function findNeighbourhood(id: string): Neighbourhood | undefined {
  return NEIGHBOURHOODS.find((n) => n.id === id);
}

/** Bounding box for coordinates we accept (Waterloo Region). Mirrored by a DB CHECK constraint. */
export const REGION_BOUNDS = {
  minLat: 43.32,
  maxLat: 43.56,
  minLng: -80.65,
  maxLng: -80.35,
} as const;
