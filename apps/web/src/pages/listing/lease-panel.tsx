import { type Availability, formatCad, formatDate, formatTerm } from '@wr/shared';

import { Avatar } from '../../components/avatar/avatar';
import { ReservePanel } from '../bookings/reserve-button';
import { cx } from '../../lib/cx';
import {
  AVAILABILITY_TEXT,
  formatInstantDate,
  formatLeaseLength,
  formatRent,
} from '../../lib/listing-format';
import styles from './lease-panel.module.css';
import { type ListingDetail } from './listing-query';

/** The colour backs up the words; it never carries the state on its own. */
const AVAILABILITY_TONE: Record<Availability, string | undefined> = {
  AVAILABLE: styles.available,
  ON_HOLD: styles.onHold,
  RESERVED: styles.reserved,
};

/** "Sep 1, 2027 – Aug 31, 2028" may wrap before the dash, never inside a date. */
function breakOnlyAtDash(range: string): string {
  return range.replace(/ (?!–)/g, String.fromCharCode(0xa0));
}

/** Rent, term, deposit, whether the term is free, and who is letting it. */
export function LeasePanel({ listing, className }: { listing: ListingDetail; className?: string }) {
  const availability = AVAILABILITY_TEXT[listing.availability];
  const { landlord } = listing;

  return (
    <aside className={cx(styles.panel, className)} aria-labelledby="lease-heading">
      <h2 id="lease-heading" className={styles.heading}>
        Rent and lease
      </h2>

      <p className={styles.rent}>
        <span className={cx('num', styles.amount)}>{formatRent(listing.rentCents)}</span>{' '}
        <span className={styles.per}>a month</span>
      </p>

      <dl className={styles.terms}>
        <div className={styles.term}>
          <dt>Lease</dt>
          <dd>
            <span className="num">
              {breakOnlyAtDash(formatTerm(listing.availableFrom, listing.leaseMonths))}
            </span>{' '}
            <span className={styles.note}>{formatLeaseLength(listing.leaseMonths)}</span>
          </dd>
        </div>
        <div className={styles.term}>
          <dt>Moves in</dt>
          <dd>
            <time className="num" dateTime={listing.availableFrom}>
              {formatDate(listing.availableFrom)}
            </time>
          </dd>
        </div>
        <div className={styles.term}>
          <dt>Deposit</dt>
          <dd>
            <span className="num">{formatCad(listing.depositCents)}</span>{' '}
            <span className={styles.note}>paid when you reserve</span>
          </dd>
        </div>
      </dl>

      <div className={cx(styles.availability, AVAILABILITY_TONE[listing.availability])}>
        <p className={styles.availabilityLabel}>
          <span className="visually-hidden">Availability: </span>
          {availability.label}
        </p>
        <p className={styles.availabilityDetail}>{availability.detail}</p>
      </div>

      {/* The site's one disclosure lives here, next to the price and the deposit. */}
      <p className={styles.sample}>
        <strong>Sample listing.</strong> Places on Waterloo Rentals can&rsquo;t actually be rented,
        and no real money changes hands.
      </p>
      {listing.status === 'PUBLISHED' && !listing.isMine && listing.availability !== 'RESERVED' && (
        <ReservePanel id={listing.id} available={listing.availability === 'AVAILABLE'} />
      )}

      <div className={styles.landlord}>
        <h3 className={styles.subheading}>Listed by</h3>
        <p className={styles.person}>
          <Avatar name={landlord.name} src={landlord.avatarUrl} />
          <span className={styles.name}>{landlord.name}</span>
        </p>
        {listing.publishedAt ? (
          <p className={styles.published}>
            Listed{' '}
            <time className="num" dateTime={listing.publishedAt}>
              {formatInstantDate(listing.publishedAt)}
            </time>
          </p>
        ) : null}
      </div>
    </aside>
  );
}
