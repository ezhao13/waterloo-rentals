import { LANDMARK_IDS, LANDMARKS, haversineKm, walkMinutes, type Landmark } from '@wr/shared';

export interface LandmarkDistanceParent {
  landmark: Landmark;
  /** Straight-line km, rounded to metres. */
  km: number;
  walkMinutes: number;
}

/** Distances from a point to every landmark, nearest first. */
export function landmarkDistances(point: { lat: number; lng: number }): LandmarkDistanceParent[] {
  return LANDMARK_IDS.map((id) => {
    const landmark = LANDMARKS[id];
    const km = haversineKm(point, landmark);
    return { landmark, km: Math.round(km * 1000) / 1000, walkMinutes: walkMinutes(km) };
  }).sort((a, b) => a.km - b.km);
}
