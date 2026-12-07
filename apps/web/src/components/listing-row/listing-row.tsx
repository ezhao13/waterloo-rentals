import { type ReactNode, useId } from 'react';
import { Link } from 'react-router';

import { type Availability, formatTerm } from '@wr/shared';

import { graphql } from '../../gql';
import { type ListingRowFragment } from '../../gql/graphql';
import { cx } from '../../lib/cx';
import {
  AVAILABILITY_TEXT,
  describeListingType,
  formatBathrooms,
  formatKm,
  formatLeaseLength,
  formatRent,
  listingFeatures,
} from '../../lib/listing-format';
import { FloorPlanThumbnail } from '../floor-plan/floor-plan';
import { Skeleton } from '../skeleton/skeleton';
import styles from './listing-row.module.css';

/*
 * What a row shows. Any query that lists listings spreads `...ListingRow`; fragment masking is
 * off, so the fields arrive on the node itself, typed as `ListingRowFragment` from gql/graphql.
 * (Registered, not exported: codegen inlines the fragment into every query that spreads it.)
 */
graphql(`
  fragment ListingRow on Listing {
    id
    title
    type
    propertyKind
    bedrooms
    bathrooms
    rentCents
    availableFrom
    leaseMonths
    furnished
    utilitiesIncluded
    laundry
    parking
    petsAllowed
    availability
    neighbourhood {
      id
      name
      city
    }
    distances {
      km
      walkMinutes
      landmark {
        id
        shortName
      }
    }
  }
`);

/** Most rows have more features than fit on one line; the listing page lists them all. */
const MAX_FEATURES = 2;

/** Only a term someone else holds earns a mark (in words); an available row needs no label. */
function AvailabilityBadge({ availability }: { availability: Availability }) {
  switch (availability) {
    case 'AVAILABLE':
      return null;
    case 'ON_HOLD':
      return <p className={cx(styles.badge, styles.onHold)}>{AVAILABILITY_TEXT.ON_HOLD.label}</p>;
    case 'RESERVED':
      return (
        <p className={cx(styles.badge, styles.reserved)}>{AVAILABILITY_TEXT.RESERVED.label}</p>
      );
  }
}

/**
 * One listing as a classified ad: floor plan, particulars, rent. The title is the row's only
 * link and is stretched over the whole row, so the row is one click target and one tab stop.
 * Render it inside a list item.
 */
export function ListingRow({
  listing,
  headingLevel = 3,
  distanceNote,
}: {
  listing: ListingRowFragment;
  /** The level below the heading of the list the row sits in. */
  headingLevel?: 2 | 3;
  /** Replaces "0.9 km to UW", e.g. with the distance to the landmark a search asked about. */
  distanceNote?: string;
}) {
  const titleId = useId();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const nearest = listing.distances[0];
  const facts = [
    describeListingType(listing),
    formatBathrooms(listing.bathrooms),
    ...listingFeatures(listing).slice(0, MAX_FEATURES),
  ];

  let distance: ReactNode = null;
  if (distanceNote) {
    distance = distanceNote;
  } else if (nearest) {
    distance = (
      <>
        <span className="num">{formatKm(nearest.km)}</span> to {nearest.landmark.shortName}
      </>
    );
  }

  return (
    <article className={styles.row} aria-labelledby={titleId}>
      <div className={styles.plan}>
        <FloorPlanThumbnail facts={listing} />
      </div>

      <div className={styles.body}>
        <Heading id={titleId} className={styles.title}>
          <Link to={`/listings/${listing.id}`} className={styles.link}>
            {listing.title}
          </Link>
        </Heading>
        {/* After the heading in reading order (someone jumping between headings hears the
            title first), above it on screen. */}
        <p className={styles.kicker}>
          <span className={styles.place}>{listing.neighbourhood.name}</span>
          {distance ? <> · {distance}</> : null}
        </p>
        <p className={styles.facts}>{facts.join(' · ')}</p>
        <p className={styles.term}>
          <span className="num">{formatTerm(listing.availableFrom, listing.leaseMonths)}</span> ·{' '}
          {formatLeaseLength(listing.leaseMonths)}
        </p>
      </div>

      <div className={styles.side}>
        <p className={styles.price}>
          <span className={cx('num', styles.rent)}>{formatRent(listing.rentCents)}</span>{' '}
          <span className={styles.perMonth}>a month</span>
        </p>
        <AvailabilityBadge availability={listing.availability} />
      </div>
    </article>
  );
}

/** Stands in for a ListingRow while it loads. Purely visual: label the region that holds it. */
export function ListingRowSkeleton() {
  return (
    <div className={cx(styles.row, styles.skeleton)} aria-hidden="true">
      <div className={styles.plan} />
      <div className={styles.body}>
        <Skeleton width="9rem" height="0.75rem" className={styles.skeletonKicker} />
        <Skeleton width="min(22rem, 90%)" height="1.25rem" />
        <Skeleton width="min(18rem, 75%)" />
        <Skeleton width="min(13rem, 60%)" />
      </div>
      <div className={styles.side}>
        <Skeleton width="4.5rem" height="1.5rem" />
      </div>
    </div>
  );
}
