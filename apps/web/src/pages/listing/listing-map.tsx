import 'leaflet/dist/leaflet.css';

import { Browser } from 'leaflet';
import { AttributionControl, Circle, MapContainer, TileLayer } from 'react-leaflet';

import styles from './listing-map.module.css';

/**
 * OpenStreetMap's own tiles: no API key or account, and fine for a site this size under the
 * tile usage policy (credit shown, the browser sends our origin as the referrer). The CSP allows
 * this host for images; listing-map.module.css mutes their colours to suit the page.
 */
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** --brick from tokens.css: Leaflet takes colours as SVG attributes, not CSS variables. */
const BRICK = '#a23b2a';
/** Big enough that the circle can't be read as a building. */
const AREA_METRES = 250;

/**
 * The general area of a listing: muted tiles and a shaded circle, no pin. Loaded on demand
 * (with Leaflet and its CSS), so the rest of the site never downloads it.
 *
 * The map itself is not a tab stop (keyboard panning off); the zoom buttons and the
 * attribution links stay reachable. Scrolling the page never zooms the map, and on touch
 * screens one finger scrolls the page instead of dragging the map.
 */
export default function ListingMap({ lat, lng }: { lat: number; lng: number }) {
  return (
    <MapContainer
      className={styles.map}
      center={[lat, lng]}
      zoom={15}
      scrollWheelZoom={false}
      keyboard={false}
      dragging={!Browser.mobile}
      attributionControl={false}
    >
      <TileLayer url={TILES} maxZoom={19} attribution={ATTRIBUTION} />
      <AttributionControl prefix={false} />
      <Circle
        center={[lat, lng]}
        radius={AREA_METRES}
        interactive={false}
        pathOptions={{ color: BRICK, weight: 2, fillColor: BRICK, fillOpacity: 0.14 }}
      />
    </MapContainer>
  );
}
