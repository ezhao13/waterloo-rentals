import { useQuery } from '@tanstack/react-query';
import { Fragment } from 'react';
import { useParams } from 'react-router';

import { type ListingStatus, WALKING_KM_PER_HOUR } from '@wr/shared';

import { Button, ButtonLink } from '../../components/button/button';
import { FloorPlanFigure } from '../../components/floor-plan/floor-plan';
import { MessagePage } from '../../components/message-page/message-page';
import { Notice } from '../../components/notice/notice';
import { Skeleton } from '../../components/skeleton/skeleton';
import { cx } from '../../lib/cx';
import { describeError, pageTitle } from '../../lib/errors';
import {
  describeListingType,
  formatBathrooms,
  formatKm,
  formatWalk,
  LAUNDRY_LABELS,
} from '../../lib/listing-format';
import { LeasePanel } from './lease-panel';
import styles from './listing-page.module.css';
import { type ListingDetail, listingQuery } from './listing-query';
import { LocationMap } from './location-map';

/** What the owner is told about a listing tenants can't see. */
const HIDDEN_FROM_TENANTS: Record<ListingStatus, { title: string; body: string } | null> = {
  DRAFT: {
    title: 'This listing is a draft',
    body: 'Only you can see it. Tenants see it once it’s published.',
  },
  PUBLISHED: null,
  ARCHIVED: {
    title: 'This listing is archived',
    body: 'Only you can see it. Tenants can’t find it any more, even with a direct link.',
  },
};

export function ListingPage() {
  const { id = '' } = useParams<'id'>();
  const { data, error, refetch, isFetching } = useQuery(listingQuery(id));

  // Data wins over a failed background refetch: the last known listing is still worth showing.
  if (data === undefined) {
    if (!error) return <ListingSkeleton />;
    return (
      <MessagePage
        title="Couldn’t load the listing"
        heading={<>We couldn&rsquo;t load this listing</>}
        alert
        action={
          <Button variant="secondary" pending={isFetching} onClick={() => void refetch()}>
            {isFetching ? 'Trying again…' : 'Try again'}
          </Button>
        }
      >
        <p>{describeError(error)}</p>
      </MessagePage>
    );
  }

  if (!data.listing) {
    return (
      <MessagePage
        title="Listing not found"
        kicker="Not found"
        heading={<>This listing isn&rsquo;t available</>}
        action={<ButtonLink to="/">See the newest listings</ButtonLink>}
      >
        <p>Its landlord may have taken it down, or the link may be wrong.</p>
      </MessagePage>
    );
  }

  return <ListingArticle key={data.listing.id} listing={data.listing} />;
}

function ListingArticle({ listing }: { listing: ListingDetail }) {
  const hidden = listing.isMine ? HIDDEN_FROM_TENANTS[listing.status] : null;
  const { neighbourhood } = listing;

  return (
    <article className={styles.page} aria-labelledby="listing-title">
      <title>{pageTitle(listing.title)}</title>

      <header className={styles.header}>
        <p className={styles.kicker}>
          {neighbourhood.name}, {neighbourhood.city}
        </p>
        <h1 id="listing-title" className={styles.title}>
          {listing.title}
        </h1>
        <p className={styles.kind}>
          {describeListingType(listing)} · {formatBathrooms(listing.bathrooms)}
        </p>
        {listing.isMine ? (
          <div className={styles.owner}>
            {hidden ? (
              <Notice title={hidden.title} className={styles.ownerNotice}>
                <p>{hidden.body}</p>
              </Notice>
            ) : null}
            <ButtonLink to={`/landlord/listings/${listing.id}/edit`} variant="secondary">
              Edit listing
            </ButtonLink>
          </div>
        ) : null}
      </header>

      <LeasePanel listing={listing} className={styles.panel} />

      <div className={styles.details}>
        <section className={styles.section} aria-labelledby="about-heading">
          <h2 id="about-heading">About this place</h2>
          <Description text={listing.description} />
        </section>

        <section className={styles.section} aria-labelledby="layout-heading">
          <h2 id="layout-heading">Layout</h2>
          {/* The listing itself is the plan's facts: a stable object, so the plan isn't redrawn. */}
          <FloorPlanFigure facts={listing} />
        </section>

        <section className={styles.section} aria-labelledby="included-heading">
          <h2 id="included-heading">What&rsquo;s included</h2>
          <Included listing={listing} />
        </section>

        <section className={styles.section} aria-labelledby="location-heading">
          <h2 id="location-heading">Location</h2>
          <div>
            <p className={styles.street}>{listing.street}</p>
            <p className={styles.area}>
              {neighbourhood.name}, {neighbourhood.city}
            </p>
          </div>
          <LocationMap location={listing.location} />
          <Distances listing={listing} />
        </section>
      </div>
    </article>
  );
}

/** Paragraphs split on blank lines; a single line break stays a line break. Text only. */
function Description({ text }: { text: string }) {
  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n\s*\n/);
  return (
    <div className={styles.prose}>
      {paragraphs.map((paragraph, i) => (
        <p key={i}>
          {paragraph.split('\n').map((line, j) => (
            <Fragment key={j}>
              {j > 0 ? <br /> : null}
              {line.trim()}
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}

function Included({ listing }: { listing: ListingDetail }) {
  const rows = [
    { term: 'Furniture', value: listing.furnished ? 'Furnished' : 'Unfurnished' },
    {
      term: 'Utilities',
      value: listing.utilitiesIncluded ? 'Included in the rent' : 'Paid by the tenant',
    },
    { term: 'Laundry', value: LAUNDRY_LABELS[listing.laundry] },
    { term: 'Parking', value: listing.parking ? 'A spot comes with the place' : 'No parking spot' },
    { term: 'Pets', value: listing.petsAllowed ? 'Allowed' : 'Not allowed' },
  ];
  return (
    <dl className={styles.ledger}>
      {rows.map((row) => (
        <div key={row.term} className={styles.row}>
          <dt>{row.term}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Distances({ listing }: { listing: ListingDetail }) {
  return (
    <div className={styles.distances}>
      <h3 id="distances-heading" className={styles.subheading}>
        Distances
      </h3>
      <p className={styles.note}>
        Measured in a straight line from the middle of the shaded area, so the real walk is a little
        longer; walking times assume an easy {WALKING_KM_PER_HOUR}&nbsp;km/h. The map shows the
        general area, not the exact address.
      </p>
      <ul className={styles.distanceList} aria-labelledby="distances-heading">
        {listing.distances.map((distance) => {
          const walk = formatWalk(distance.walkMinutes);
          return (
            <li key={distance.landmark.id} className={styles.distance}>
              <span>{distance.landmark.name}</span>
              <span className={styles.figures}>
                <span className="num">{formatKm(distance.km)}</span>
                {walk ? <span className={styles.walk}>{walk}</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Shaped like the page: title block, lease panel, then the first section's text. */
function ListingSkeleton() {
  return (
    <div role="status" className={styles.page}>
      <title>{pageTitle('Listing')}</title>
      <span className="visually-hidden">Loading the listing…</span>
      <div className={cx(styles.header, styles.skeletonStack)}>
        <Skeleton width="9rem" height="0.875rem" />
        <Skeleton width="min(34rem, 100%)" height="2rem" />
        <Skeleton width="min(20rem, 70%)" height="2rem" />
        <Skeleton width="min(22rem, 85%)" height="1.125rem" />
      </div>
      <div className={cx(styles.panel, styles.skeletonPanel)}>
        <Skeleton width="7rem" height="0.8125rem" />
        <Skeleton width="8rem" height="2.5rem" />
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className={styles.skeletonRow}>
            <Skeleton width="4rem" />
            <Skeleton width={i === 0 ? '12rem' : '7rem'} />
          </div>
        ))}
        <Skeleton height="4.5rem" />
      </div>
      <div className={cx(styles.details, styles.skeletonSection)}>
        <Skeleton width="12rem" height="1.75rem" />
        <div className={styles.skeletonStack}>
          {['100%', '96%', '100%', '92%', '60%'].map((width, i) => (
            <Skeleton key={i} width={width} height="1rem" />
          ))}
        </div>
      </div>
    </div>
  );
}
