import { createHash } from 'node:crypto';

import { findNeighbourhood, REGION_BOUNDS } from '@wr/shared';

/** How far from the neighbourhood's centre a listing's pin may sit. */
export const OFFSET_METRES = { min: 150, max: 450 } as const;

const METRES_PER_DEGREE_LAT = 111_320;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Where a listing appears on the map: its neighbourhood's centre plus an offset
 * that depends only on the listing's id, so the pin never moves between visits
 * yet never marks a real address. Landlords never enter coordinates.
 */
export function approximateLocation(
  neighbourhoodId: string,
  listingId: string,
): { lat: number; lng: number } {
  const centre = findNeighbourhood(neighbourhoodId);
  if (!centre) throw new Error(`unknown neighbourhood: ${neighbourhoodId}`);

  const digest = createHash('sha256').update(`wr-location:${listingId}`).digest();
  const angle = (digest.readUInt32BE(0) / 0x1_0000_0000) * 2 * Math.PI;
  const spread = digest.readUInt32BE(4) / 0x1_0000_0000;
  const metres = OFFSET_METRES.min + spread * (OFFSET_METRES.max - OFFSET_METRES.min);

  const dLat = (metres * Math.cos(angle)) / METRES_PER_DEGREE_LAT;
  const dLng =
    (metres * Math.sin(angle)) / (METRES_PER_DEGREE_LAT * Math.cos((centre.lat * Math.PI) / 180));
  return {
    lat: Number(clamp(centre.lat + dLat, REGION_BOUNDS.minLat, REGION_BOUNDS.maxLat).toFixed(4)),
    lng: Number(clamp(centre.lng + dLng, REGION_BOUNDS.minLng, REGION_BOUNDS.maxLng).toFixed(4)),
  };
}
