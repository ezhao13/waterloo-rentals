import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, ButtonLink } from '../../components/button/button';
import { graphql } from '../../gql';
import { execute } from '../../lib/graphql';
import { describeError } from '../../lib/errors';
import { useViewer } from '../../lib/viewer';

const Checkout = graphql(`
  mutation ReserveListing($listingId: ID!) {
    startCheckout(listingId: $listingId) {
      url
      booking {
        id
      }
    }
  }
`);

export function CheckoutButton({
  id,
  label = 'Reserve this term',
}: {
  id: string;
  label?: string;
}) {
  const queries = useQueryClient();
  const start = useMutation({
    mutationFn: () => execute(Checkout, { listingId: id }),
    onSuccess: ({ startCheckout }) => window.location.assign(startCheckout.url),
    onError: () => void queries.invalidateQueries({ queryKey: ['listing', id] }),
  });
  return (
    <div>
      <Button onClick={() => start.mutate()} pending={start.isPending}>
        {start.isPending ? 'Opening checkout…' : label}
      </Button>
      {start.isError && <p role="alert">{describeError(start.error)}</p>}
    </div>
  );
}

export function ReservePanel({ id, available }: { id: string; available: boolean }) {
  const viewer = useViewer();
  if (viewer.data === undefined || viewer.data?.role === 'LANDLORD') return null;
  if (!available)
    return viewer.data?.role === 'TENANT' ? (
      <ButtonLink variant="quiet" to="/bookings">
        Your bookings
      </ButtonLink>
    ) : null;
  return (
    <div>
      {viewer.data?.role === 'TENANT' ? (
        <CheckoutButton id={id} />
      ) : (
        <ButtonLink to={'/sign-in?returnTo=' + encodeURIComponent('/listings/' + id)}>
          Sign in to reserve
        </ButtonLink>
      )}
      <p>
        At checkout use the test card 4242 4242 4242 4242, any future expiry and any three-digit
        CVC.
      </p>
    </div>
  );
}
