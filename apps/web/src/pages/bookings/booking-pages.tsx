import { addDays, formatCad, formatDate } from '@wr/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';

import { Button, ButtonLink } from '../../components/button/button';
import { ErrorState } from '../../components/error-state/error-state';
import { MessagePage } from '../../components/message-page/message-page';
import { Notice } from '../../components/notice/notice';
import { Skeleton } from '../../components/skeleton/skeleton';
import { graphql } from '../../gql';
import type { BookingStatus, ReservationFieldsFragment } from '../../gql/graphql';
import { cx } from '../../lib/cx';
import { describeError, pageTitle } from '../../lib/errors';
import { execute } from '../../lib/graphql';
import { keepDatesWhole } from '../../lib/listing-format';
import { useSignedInViewer } from '../../lib/viewer';
import styles from './bookings.module.css';
import { CheckoutButton } from './reserve-panel';

graphql(`
  fragment ReservationFields on Booking {
    id
    status
    moveIn
    moveOut
    depositCents
    holdExpiresAt
    listing {
      id
      title
    }
    tenant {
      id
      name
    }
  }
`);

const MyBookings = graphql(`
  query MyReservations {
    myBookings {
      ...ReservationFields
    }
  }
`);

const ReceivedBookings = graphql(`
  query ReceivedReservations {
    landlordBookings {
      ...ReservationFields
    }
  }
`);

const OneBooking = graphql(`
  query Reservation($id: ID!) {
    booking(id: $id) {
      ...ReservationFields
    }
  }
`);

const CancelBooking = graphql(`
  mutation CancelReservation($id: ID!) {
    cancelBooking(id: $id) {
      ...ReservationFields
    }
  }
`);

/** While a hold waits for Stripe, the booking page asks again this often. */
export const POLL_MS = 3000;

/** The label is the state; the tone only backs it up (river = done, amber = waiting). */
const STATUS: Record<BookingStatus, { label: string; tone?: 'river' | 'amber' }> = {
  PENDING_PAYMENT: { label: 'Awaiting payment', tone: 'amber' },
  CONFIRMED: { label: 'Confirmed', tone: 'river' },
  EXPIRED: { label: 'Hold expired' },
  CANCELLED: { label: 'Cancelled' },
  REFUNDED: { label: 'Deposit refunded' },
};

const TIME = new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit' });

/** Ends a sentence on a time without doubling the stop: en-CA writes "10:48 p.m.". */
function withFullStop(text: string): string {
  return text.endsWith('.') ? text : `${text}.`;
}

/** What the state means for the person reading: the tenant who reserved, or the landlord. */
function statusDetail(row: ReservationFieldsFragment, mine: boolean): string {
  switch (row.status) {
    case 'PENDING_PAYMENT': {
      const until = TIME.format(new Date(row.holdExpiresAt));
      return mine
        ? `If you’ve paid, this page updates as soon as Stripe confirms it. The term is held for you until ${withFullStop(until)}`
        : `The tenant is paying the deposit. If they don’t finish by ${until}, the term opens up again.`;
    }
    case 'CONFIRMED':
      return mine
        ? 'Your deposit is paid and the term is yours.'
        : 'The deposit is paid and the term is booked.';
    case 'EXPIRED':
      return 'The hold ended before payment was confirmed, so the term was released. A payment that still went through is refunded in full.';
    case 'CANCELLED':
      return mine
        ? 'You cancelled this hold before paying, so the term was released.'
        : 'The tenant cancelled this hold before paying, so the term was released.';
    case 'REFUNDED':
      return mine
        ? 'Another tenant completed their reservation first, so your deposit was refunded in full.'
        : 'Another tenant reserved the term first, so this deposit was refunded in full.';
  }
}

/** "Sep 1, 2027 – Apr 30, 2028": the last night is the day before move-out. */
function termText(row: Pick<ReservationFieldsFragment, 'moveIn' | 'moveOut'>): string {
  return keepDatesWhole(`${formatDate(row.moveIn)} – ${formatDate(addDays(row.moveOut, -1))}`);
}

function StatusBadge({ status }: { status: BookingStatus }) {
  const { label, tone } = STATUS[status];
  return <span className={cx(styles.badge, tone && styles[tone])}>{label}</span>;
}

/**
 * A tenant's own bookings (`/bookings`) or, with `received`, the bookings tenants have made on
 * the landlord's listings (`/landlord/bookings`). Newest first, as the API returns them.
 */
export function BookingsPage({ received = false }: { received?: boolean }) {
  const title = received ? 'Tenant bookings' : 'Your bookings';
  const query = useQuery({
    queryKey: ['bookings', received ? 'received' : 'mine'],
    queryFn: async ({ signal }) =>
      received
        ? (await execute(ReceivedBookings, undefined, { signal })).landlordBookings
        : (await execute(MyBookings, undefined, { signal })).myBookings,
  });

  return (
    <section className={styles.page}>
      <title>{pageTitle(title)}</title>
      <header className={styles.header}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.lead}>
          {received
            ? 'Holds and paid deposits on your listings. A hold lasts while the tenant pays; it becomes a booking once Stripe confirms the deposit.'
            : 'Terms you’ve reserved or started to reserve. Open one to see its status or to finish paying.'}
        </p>
      </header>

      {query.isPending ? (
        <div role="status" className={styles.ledger}>
          <span className="visually-hidden">Loading bookings…</span>
          {[0, 1, 2].map((i) => (
            <div key={i} className={styles.row} aria-hidden="true">
              <div className={styles.rowMain}>
                <Skeleton width="60%" height="1.25rem" />
                <Skeleton width="40%" />
              </div>
            </div>
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState
          title="Your bookings couldn’t load"
          error={query.error}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : query.data.length === 0 ? (
        <div className={styles.empty}>
          <p>
            {received
              ? 'No tenant has reserved one of your listings yet. Bookings appear here as soon as a tenant starts paying a deposit.'
              : 'You haven’t reserved a place yet. When you reserve a term, it appears here.'}
          </p>
          <ButtonLink variant="secondary" to={received ? '/landlord' : '/'}>
            {received ? 'Go to your listings' : 'Find a place'}
          </ButtonLink>
        </div>
      ) : (
        <ul className={styles.ledger}>
          {query.data.map((row) => (
            <li key={row.id} className={styles.row}>
              <div className={styles.rowMain}>
                <h2 className={styles.rowTitle}>
                  <Link to={`/bookings/${row.id}`}>{row.listing.title}</Link>
                </h2>
                <p className={styles.rowTerm}>
                  <span className="num">{termText(row)}</span>
                  {received ? (
                    <span>
                      Tenant <span className={styles.tenant}>{row.tenant.name}</span>
                    </span>
                  ) : null}
                </p>
              </div>
              <div className={styles.rowSide}>
                <StatusBadge status={row.status} />
                <span className={styles.deposit}>
                  <span className="num">{formatCad(row.depositCents)}</span> deposit
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * One booking, for its tenant or the listing's landlord. Stripe sends tenants back here after
 * Checkout; the page never trusts that redirect and polls until the webhook has decided.
 */
export function BookingPage() {
  const { id = '' } = useParams<'id'>();
  const viewer = useSignedInViewer();
  const queries = useQueryClient();
  const query = useQuery({
    queryKey: ['booking', id],
    queryFn: async ({ signal }) => (await execute(OneBooking, { id }, { signal })).booking,
    refetchInterval: (q) => (q.state.data?.status === 'PENDING_PAYMENT' ? POLL_MS : false),
  });
  const cancel = useMutation({
    mutationFn: () => execute(CancelBooking, { id }),
    onSuccess: ({ cancelBooking }) => {
      queries.setQueryData(['booking', id], cancelBooking);
      for (const key of ['bookings', 'listing', 'listings', 'search', 'my-listings'])
        void queries.invalidateQueries({ queryKey: [key] });
    },
  });

  if (query.data === undefined) {
    if (!query.isError) {
      return (
        <section className={styles.page}>
          <title>{pageTitle('Booking')}</title>
          <div role="status" className={styles.detailSkeleton}>
            <span className="visually-hidden">Loading the booking…</span>
            <Skeleton width="8rem" />
            <Skeleton width="70%" height="2.25rem" />
            <Skeleton width="100%" height="5rem" />
          </div>
        </section>
      );
    }
    return (
      <MessagePage
        title="Couldn’t load the booking"
        heading={<>We couldn&rsquo;t load this booking</>}
        alert
        action={
          <Button
            variant="secondary"
            pending={query.isFetching}
            onClick={() => void query.refetch()}
          >
            {query.isFetching ? 'Trying again…' : 'Try again'}
          </Button>
        }
      >
        <p>{describeError(query.error)}</p>
      </MessagePage>
    );
  }

  const row = query.data;
  const allBookings = viewer.role === 'LANDLORD' ? '/landlord/bookings' : '/bookings';
  if (!row) {
    return (
      <MessagePage
        title="Booking not found"
        kicker="Not found"
        heading={<>This booking isn&rsquo;t available</>}
        action={<ButtonLink to={allBookings}>See all bookings</ButtonLink>}
      >
        <p>Only the tenant who reserved and the listing&rsquo;s landlord can see a booking.</p>
      </MessagePage>
    );
  }

  const mine = row.tenant.id === viewer.id;
  const { label, tone } = STATUS[row.status];
  const canAct = mine && viewer.role === 'TENANT' && row.status === 'PENDING_PAYMENT';

  return (
    <article className={styles.page}>
      <title>{pageTitle(`${label}: ${row.listing.title}`)}</title>
      <header className={styles.detailHeader}>
        <p className={styles.kicker}>{mine ? 'Your booking' : 'Booking on your listing'}</p>
        <h1 className={styles.detailTitle}>{row.listing.title}</h1>
        <p>
          <Link to={`/listings/${row.listing.id}`}>View the listing</Link>
        </p>
      </header>

      <div className={cx(styles.state, tone && styles[tone])}>
        {/* Only the label is live: polling flips it, and that is the news. */}
        <p role="status" className={styles.stateLabel}>
          {label}
        </p>
        <p className={styles.stateDetail}>{statusDetail(row, mine)}</p>
      </div>

      {canAct ? (
        <div className={styles.actions}>
          <CheckoutButton listingId={row.listing.id} label="Return to checkout" />
          <Button variant="secondary" pending={cancel.isPending} onClick={() => cancel.mutate()}>
            {cancel.isPending ? 'Cancelling…' : 'Cancel hold'}
          </Button>
        </div>
      ) : null}
      {cancel.isError ? (
        <Notice tone="error" role="alert">
          {describeError(cancel.error)}
        </Notice>
      ) : null}

      <dl className={styles.facts}>
        <div className={styles.fact}>
          <dt>Lease</dt>
          <dd className="num">{termText(row)}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Deposit</dt>
          <dd className="num">{formatCad(row.depositCents)}</dd>
        </div>
        {mine ? null : (
          <div className={styles.fact}>
            <dt>Tenant</dt>
            <dd>{row.tenant.name}</dd>
          </div>
        )}
      </dl>

      <p>
        <Link to={allBookings}>All bookings</Link>
      </p>
    </article>
  );
}
