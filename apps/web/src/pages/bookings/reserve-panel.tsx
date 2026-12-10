import { type Availability } from '@wr/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';

import { Button, ButtonLink } from '../../components/button/button';
import { Notice } from '../../components/notice/notice';
import { graphql } from '../../gql';
import { describeError } from '../../lib/errors';
import { execute } from '../../lib/graphql';
import { leaveFor } from '../../lib/leave-site';
import { signInHref, useViewer, welcomeHref } from '../../lib/viewer';
import styles from './reserve-panel.module.css';

const StartCheckout = graphql(`
  mutation ReserveListing($listingId: ID!) {
    startCheckout(listingId: $listingId) {
      url
      booking {
        id
      }
    }
  }
`);

/**
 * Places (or picks up) the tenant's hold and goes to Stripe Checkout. The server reuses an
 * existing hold and session, so "Return to checkout" is the same request.
 */
export function CheckoutButton({
  listingId,
  label = 'Reserve this term',
  variant,
}: {
  listingId: string;
  label?: string;
  variant?: 'primary' | 'secondary';
}) {
  const queries = useQueryClient();
  const start = useMutation({
    mutationFn: () => execute(StartCheckout, { listingId }),
    onSuccess: ({ startCheckout }) => leaveFor(startCheckout.url),
    // A conflict usually means the term's state changed under us: show the new state.
    onError: () => {
      void queries.invalidateQueries({ queryKey: ['listing', listingId] });
      void queries.invalidateQueries({ queryKey: ['bookings'] });
    },
  });
  // Stay busy after success too: the page is about to unload for Stripe.
  const busy = start.isPending || start.isSuccess;

  return (
    <div className={styles.checkout}>
      <Button variant={variant} pending={busy} onClick={() => start.mutate()}>
        {busy ? 'Opening checkout…' : label}
      </Button>
      {start.isError ? (
        <Notice tone="error" role="alert" className={styles.error}>
          {describeError(start.error)}
        </Notice>
      ) : null}
    </div>
  );
}

/** Where to pay and with what: the only mention of Stripe's test mode on the site. */
function TestCardNote() {
  return (
    <p className={styles.card}>
      Checkout runs in Stripe&rsquo;s test mode. Pay with card{' '}
      <span className="num">4242&nbsp;4242&nbsp;4242&nbsp;4242</span>, any future expiry date and
      any CVC.
    </p>
  );
}

/**
 * The lease panel's call to action, for a published listing that isn't the viewer's own and
 * isn't reserved: reserve it, or the step that comes first (sign in, choose to be a tenant).
 */
export function ReservePanel({
  listingId,
  availability,
}: {
  listingId: string;
  availability: Exclude<Availability, 'RESERVED'>;
}) {
  const viewer = useViewer();
  // Until we know who is looking, show nothing rather than the wrong action.
  if (viewer.data === undefined) return null;
  const me = viewer.data;
  const here = `/listings/${listingId}`;

  if (availability === 'ON_HOLD') {
    // Someone is paying. If it's this tenant, their bookings page has the way back.
    return me?.role === 'TENANT' ? (
      <p className={styles.hint}>
        Started this checkout yourself? <Link to="/bookings">Return to it from your bookings</Link>.
      </p>
    ) : null;
  }

  if (me?.role === 'LANDLORD') {
    return (
      <p className={styles.hint}>
        Landlord accounts can&rsquo;t reserve. To try reserving, switch to tenant on{' '}
        <Link to="/account">your account page</Link>.
      </p>
    );
  }

  return (
    <div className={styles.panel}>
      {me === null ? (
        <ButtonLink to={signInHref(here)}>Sign in to reserve</ButtonLink>
      ) : me.role === null ? (
        <ButtonLink to={welcomeHref(here)}>Choose tenant to reserve</ButtonLink>
      ) : (
        <CheckoutButton listingId={listingId} />
      )}
      <TestCardNote />
    </div>
  );
}
