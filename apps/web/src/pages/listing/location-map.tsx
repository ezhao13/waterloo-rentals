import { Component, lazy, type ReactNode, Suspense } from 'react';

import styles from './location-map.module.css';

/** Leaflet is a separate download, fetched only when a listing page opens. */
const ListingMap = lazy(() => import('./listing-map'));

/**
 * If the map's download (or Leaflet itself) fails, say so in the map's place: the street,
 * the distances and the rest of the page don't depend on it.
 */
class MapErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** The approximate area on a map, in a box that keeps its size while loading or failed. */
export function LocationMap({ location }: { location: { lat: number; lng: number } }) {
  return (
    <figure className={styles.figure}>
      <div className={styles.frame}>
        <MapErrorBoundary fallback={<p className={styles.message}>The map couldn&rsquo;t load.</p>}>
          <Suspense
            fallback={
              <p role="status" className={styles.message}>
                Loading the map…
              </p>
            }
          >
            {/* A new place is a new map: Leaflet only reads the centre when it starts. */}
            <ListingMap
              key={`${location.lat},${location.lng}`}
              lat={location.lat}
              lng={location.lng}
            />
          </Suspense>
        </MapErrorBoundary>
      </div>
      <figcaption className={styles.caption}>
        The shaded circle is the approximate area, not the exact address.
      </figcaption>
    </figure>
  );
}
