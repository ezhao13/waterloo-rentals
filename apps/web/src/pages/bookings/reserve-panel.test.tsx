import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type RouteObject } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { leaveFor } from '../../lib/leave-site';
import { VIEWER_KEY } from '../../lib/viewer';
import { reply, SIGNED_OUT, stubApi } from '../../test/api';
import { renderRoute } from '../../test/render';
import { LANDLORD, NEWCOMER, signedInAs, TENANT } from '../../test/viewers';
import { ReservePanel } from './reserve-panel';

vi.mock('../../lib/leave-site', () => ({ leaveFor: vi.fn() }));

const LISTING = '7c2736e6-d94f-4017-8581-46428ff5c38a';
const BOOKING = '45f01a09-ecbc-4fa1-9b5d-5a1f941b46f3';
const CHECKOUT_URL = 'https://checkout.stripe.com/c/pay/cs_test_a1';

function routes(availability: 'AVAILABLE' | 'ON_HOLD' = 'AVAILABLE'): RouteObject[] {
  return [{ path: '*', element: <ReservePanel listingId={LISTING} availability={availability} /> }];
}

beforeEach(() => {
  vi.mocked(leaveFor).mockClear();
});

describe('ReservePanel', () => {
  it('sends a signed-out visitor to sign in and back, and says how to pay', async () => {
    stubApi({ Viewer: SIGNED_OUT });
    renderRoute('/', { routes: routes() });

    const link = await screen.findByRole('link', { name: 'Sign in to reserve' });
    expect(link).toHaveAttribute(
      'href',
      `/sign-in?returnTo=${encodeURIComponent(`/listings/${LISTING}`)}`,
    );
    expect(screen.getByText(/test mode/)).toHaveTextContent('4242 4242 4242 4242');
  });

  it('asks someone who has not chosen a role to choose tenant first', async () => {
    stubApi({ Viewer: signedInAs(NEWCOMER) });
    renderRoute('/', { routes: routes() });

    expect(await screen.findByRole('link', { name: 'Choose tenant to reserve' })).toHaveAttribute(
      'href',
      `/welcome?returnTo=${encodeURIComponent(`/listings/${LISTING}`)}`,
    );
  });

  it('tells a landlord how to try reserving instead of offering a button that would fail', async () => {
    stubApi({ Viewer: signedInAs(LANDLORD) });
    renderRoute('/', { routes: routes() });

    expect(await screen.findByText(/Landlord accounts can’t reserve/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'your account page' })).toHaveAttribute(
      'href',
      '/account',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText(/test mode/)).not.toBeInTheDocument();
  });

  it('places the hold and leaves for Stripe Checkout, staying busy while the page unloads', async () => {
    const user = userEvent.setup();
    const api = stubApi({
      Viewer: signedInAs(TENANT),
      ReserveListing: reply.data({
        startCheckout: { url: CHECKOUT_URL, booking: { id: BOOKING } },
      }),
    });
    renderRoute('/', { routes: routes() });

    await user.click(await screen.findByRole('button', { name: 'Reserve this term' }));

    await waitFor(() => expect(leaveFor).toHaveBeenCalledWith(CHECKOUT_URL));
    expect(api.calls('ReserveListing')).toEqual([{ listingId: LISTING }]);
    const button = screen.getByRole('button', { name: 'Opening checkout…' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
  });

  it('explains a conflict and lets the tenant try again', async () => {
    const user = userEvent.setup();
    stubApi({
      Viewer: signedInAs(TENANT),
      ReserveListing: reply.error(
        'CONFLICT',
        'Someone else has already reserved this term or is completing checkout.',
      ),
    });
    renderRoute('/', { routes: routes() });

    await user.click(await screen.findByRole('button', { name: 'Reserve this term' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Someone else has already reserved this term or is completing checkout.',
    );
    expect(screen.getByRole('button', { name: 'Reserve this term' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(leaveFor).not.toHaveBeenCalled();
  });

  it('points a tenant at their bookings while a term is on hold, in case the hold is theirs', async () => {
    stubApi({ Viewer: signedInAs(TENANT) });
    renderRoute('/', { routes: routes('ON_HOLD') });

    expect(
      await screen.findByRole('link', { name: 'Return to it from your bookings' }),
    ).toHaveAttribute('href', '/bookings');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('offers nothing to a signed-out visitor while a term is on hold', async () => {
    stubApi({ Viewer: SIGNED_OUT });
    const { container, queryClient } = renderRoute('/', { routes: routes('ON_HOLD') });

    await waitFor(() => expect(queryClient.getQueryState(VIEWER_KEY)?.status).toBe('success'));
    expect(container).toBeEmptyDOMElement();
  });
});
