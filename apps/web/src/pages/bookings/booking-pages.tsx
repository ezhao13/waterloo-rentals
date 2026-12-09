import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { addDays, formatCad, formatDate } from '@wr/shared';
import { Button } from '../../components/button/button';
import { ErrorState } from '../../components/error-state/error-state';
import { graphql } from '../../gql';
import type { ReservationFieldsFragment } from '../../gql/graphql';
import { execute } from '../../lib/graphql';
import { describeError, pageTitle } from '../../lib/errors';
import { useViewer } from '../../lib/viewer';
import { CheckoutButton } from './reserve-button';
import styles from './bookings.module.css';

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
const Mine = graphql(`
  query MyReservations {
    myBookings {
      ...ReservationFields
    }
  }
`);
const Landlord = graphql(`
  query ReceivedReservations {
    landlordBookings {
      ...ReservationFields
    }
  }
`);
const One = graphql(`
  query Reservation($id: ID!) {
    booking(id: $id) {
      ...ReservationFields
    }
  }
`);
const Cancel = graphql(`
  mutation CancelReservation($id: ID!) {
    cancelBooking(id: $id) {
      ...ReservationFields
    }
  }
`);

const statusText = {
  PENDING_PAYMENT: 'Awaiting payment confirmation',
  CONFIRMED: 'Confirmed',
  EXPIRED: 'Hold expired',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Deposit refunded',
} as const;

function Term({ row }: { row: ReservationFieldsFragment }) {
  return (
    <>
      {formatDate(row.moveIn)} – {formatDate(addDays(row.moveOut, -1))}
    </>
  );
}
export function BookingsPage({ received = false }: { received?: boolean }) {
  const title = received ? 'Bookings on your listings' : 'Your bookings';
  const query = useQuery({
    queryKey: ['bookings', received ? 'received' : 'mine'],
    queryFn: async ({ signal }) =>
      received
        ? (await execute(Landlord, undefined, { signal })).landlordBookings
        : (await execute(Mine, undefined, { signal })).myBookings,
  });
  return (
    <section className={styles.page}>
      <title>{pageTitle(title)}</title>
      <h1>{title}</h1>
      {query.isPending ? (
        <p role="status">Loading bookings…</p>
      ) : query.isError ? (
        <ErrorState
          title="Bookings could not load"
          error={query.error}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : query.data.length ? (
        <ul className={styles.rows}>
          {query.data.map((row) => (
            <li key={row.id}>
              <h2>
                <Link to={'/bookings/' + row.id}>{row.listing.title}</Link>
              </h2>
              <p>
                <Term row={row} /> · {formatCad(row.depositCents)} deposit
              </p>
              {received && <p>{row.tenant.name}</p>}
              <strong>{statusText[row.status]}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          {received
            ? 'Bookings will appear here when tenants reserve your listings.'
            : 'You haven’t reserved a place yet.'}{' '}
          <Link to={received ? '/landlord' : '/'}>
            {received ? 'View your listings' : 'Browse rentals'}
          </Link>
        </p>
      )}
    </section>
  );
}

export function BookingPage() {
  const { id = '' } = useParams();
  const viewer = useViewer();
  const queries = useQueryClient();
  const query = useQuery({
    queryKey: ['booking', id],
    queryFn: ({ signal }) => execute(One, { id }, { signal }),
    refetchInterval: (q) => (q.state.data?.booking?.status === 'PENDING_PAYMENT' ? 3000 : false),
  });
  const cancel = useMutation({
    mutationFn: () => execute(Cancel, { id }),
    onSuccess: ({ cancelBooking }) => {
      queries.setQueryData(['booking', id], { booking: cancelBooking });
      for (const key of ['bookings', 'listing', 'listings', 'search'])
        void queries.invalidateQueries({ queryKey: [key] });
    },
  });
  const row = query.data?.booking;
  const title = 'Booking details';
  return (
    <section className={styles.page}>
      <title>{pageTitle(title)}</title>
      <h1>{title}</h1>
      {query.isPending ? (
        <p role="status">Loading booking…</p>
      ) : query.isError ? (
        <ErrorState
          title="Booking could not load"
          error={query.error}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : !row ? (
        <p>This booking could not be found.</p>
      ) : (
        <>
          <h2>
            <Link to={'/listings/' + row.listing.id}>{row.listing.title}</Link>
          </h2>
          <p role="status">
            <strong>{statusText[row.status]}</strong>
          </p>
          <dl className={styles.facts}>
            <dt>Lease</dt>
            <dd>
              <Term row={row} />
            </dd>
            <dt>Deposit</dt>
            <dd>{formatCad(row.depositCents)}</dd>
            <dt>Tenant</dt>
            <dd>{row.tenant.name}</dd>
          </dl>
          {row.status === 'PENDING_PAYMENT' && (
            <>
              <p>
                Waiting for Stripe to confirm payment. This page updates automatically. Your hold
                ends at{' '}
                {new Date(row.holdExpiresAt).toLocaleTimeString('en-CA', {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
                .
              </p>
              {row.tenant.id === viewer.data?.id && viewer.data.role === 'TENANT' && (
                <div className={styles.actions}>
                  <CheckoutButton id={row.listing.id} label="Return to checkout" />
                  <Button
                    variant="secondary"
                    pending={cancel.isPending}
                    onClick={() => cancel.mutate()}
                  >
                    Cancel hold
                  </Button>
                </div>
              )}
            </>
          )}
          {cancel.isError && <p role="alert">{describeError(cancel.error)}</p>}
          <Link to={viewer.data?.role === 'LANDLORD' ? '/landlord/bookings' : '/bookings'}>
            All bookings
          </Link>
        </>
      )}
    </section>
  );
}
