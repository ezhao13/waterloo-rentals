import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type ReservationFieldsFragment } from '../../gql/graphql';
import { reply, type StubReply, stubApi } from '../../test/api';
import { renderRoute } from '../../test/render';
import { LANDLORD, signedInAs, TENANT } from '../../test/viewers';
import { POLL_MS } from './booking-pages';

const BOOKING = '45f01a09-ecbc-4fa1-9b5d-5a1f941b46f3';
const LISTING = '7c2736e6-d94f-4017-8581-46428ff5c38a';
const TITLE = 'Furnished room in a five-bedroom house on Lester';

function booking(overrides: Partial<ReservationFieldsFragment> = {}): ReservationFieldsFragment {
  return {
    id: BOOKING,
    status: 'CONFIRMED',
    moveIn: '2027-09-01',
    moveOut: '2028-05-01',
    depositCents: 89_500,
    holdExpiresAt: '2027-08-01T20:35:00.000Z',
    listing: { id: LISTING, title: TITLE },
    tenant: { id: TENANT.id, name: TENANT.name },
    ...overrides,
  };
}

const main = () => within(screen.getByRole('main'));

afterEach(() => {
  vi.useRealTimers();
});

describe('Your bookings', () => {
  it('lists each booking with its term, deposit and status, linked to its page', async () => {
    stubApi({
      Viewer: signedInAs(TENANT),
      MyReservations: reply.data({
        myBookings: [
          booking(),
          booking({
            id: '9e3f6a2b-1c4d-4e5f-8a7b-6c5d4e3f2a1b',
            status: 'PENDING_PAYMENT',
            listing: { id: LISTING, title: 'Two-bedroom apartment near Laurier' },
          }),
        ],
      }),
    });
    renderRoute('/bookings');

    expect(await main().findByRole('heading', { level: 1, name: 'Your bookings' })).toBeVisible();
    const rows = within(await main().findByRole('list')).getAllByRole('listitem');
    expect(rows).toHaveLength(2);

    const first = within(rows[0] as HTMLElement);
    expect(first.getByRole('link', { name: TITLE })).toHaveAttribute(
      'href',
      `/bookings/${BOOKING}`,
    );
    // The last night is the day before move-out.
    expect(rows[0]).toHaveTextContent('Sep 1, 2027 – Apr 30, 2028');
    expect(rows[0]).toHaveTextContent('$895 deposit');
    expect(rows[0]).toHaveTextContent('Confirmed');
    expect(rows[1]).toHaveTextContent('Awaiting payment');
    // Tenants see their own bookings: no tenant name on each row.
    expect(rows[0]).not.toHaveTextContent(TENANT.name);
  });

  it('says when there are none yet and where to find a place', async () => {
    stubApi({ Viewer: signedInAs(TENANT), MyReservations: reply.data({ myBookings: [] }) });
    renderRoute('/bookings');

    expect(await main().findByText(/haven’t reserved a place yet/)).toBeVisible();
    expect(main().getByRole('link', { name: 'Find a place' })).toHaveAttribute('href', '/');
  });

  it('explains a failed load and recovers on retry', async () => {
    const user = userEvent.setup();
    const api = stubApi({ Viewer: signedInAs(TENANT), MyReservations: reply.offline() });
    renderRoute('/bookings');

    const alert = await main().findByRole('alert');
    expect(alert).toHaveTextContent('Your bookings couldn’t load');

    api.set('MyReservations', reply.data({ myBookings: [booking()] }));
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await main().findByRole('link', { name: TITLE })).toBeVisible();
  });

  it('shows landlords the bookings on their listings, with who made them', async () => {
    stubApi({
      Viewer: signedInAs(LANDLORD),
      ReceivedReservations: reply.data({ landlordBookings: [booking()] }),
    });
    renderRoute('/landlord/bookings');

    expect(await main().findByRole('heading', { level: 1, name: 'Tenant bookings' })).toBeVisible();
    const row = (await main().findAllByRole('listitem'))[0];
    expect(row).toHaveTextContent(TENANT.name);
    expect(row).toHaveTextContent('Confirmed');
  });
});

describe('A booking', () => {
  it('waits for Stripe while payment is pending, then announces the confirmation', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let answer: StubReply = reply.data({ booking: booking({ status: 'PENDING_PAYMENT' }) });
    const api = stubApi({ Viewer: signedInAs(TENANT), Reservation: () => answer });
    renderRoute(`/bookings/${BOOKING}`);

    expect(await main().findByRole('heading', { level: 1, name: TITLE })).toBeVisible();
    expect(main().getByRole('status')).toHaveTextContent('Awaiting payment');
    expect(main().getByText(/updates as soon as Stripe confirms it/)).toBeVisible();
    expect(main().getByRole('button', { name: 'Return to checkout' })).toBeVisible();

    answer = reply.data({ booking: booking({ status: 'CONFIRMED' }) });
    await vi.advanceTimersByTimeAsync(POLL_MS);

    await waitFor(() => expect(main().getByRole('status')).toHaveTextContent('Confirmed'));
    expect(main().getByText('Your deposit is paid and the term is yours.')).toBeVisible();
    expect(main().queryByRole('button', { name: 'Return to checkout' })).not.toBeInTheDocument();

    // Confirmed is final: no more polling.
    const asked = api.calls('Reservation').length;
    await vi.advanceTimersByTimeAsync(POLL_MS * 2);
    expect(api.calls('Reservation')).toHaveLength(asked);
  });

  it('lets the tenant cancel an unpaid hold', async () => {
    const user = userEvent.setup();
    const api = stubApi({
      Viewer: signedInAs(TENANT),
      Reservation: reply.data({ booking: booking({ status: 'PENDING_PAYMENT' }) }),
      CancelReservation: reply.data({ cancelBooking: booking({ status: 'CANCELLED' }) }),
    });
    renderRoute(`/bookings/${BOOKING}`);

    await user.click(await main().findByRole('button', { name: 'Cancel hold' }));

    await waitFor(() => expect(main().getByRole('status')).toHaveTextContent('Cancelled'));
    expect(api.calls('CancelReservation')).toEqual([{ id: BOOKING }]);
    expect(main().getByText(/You cancelled this hold before paying/)).toBeVisible();
    expect(main().queryByRole('button', { name: 'Cancel hold' })).not.toBeInTheDocument();
  });

  it('says why a cancellation failed', async () => {
    const user = userEvent.setup();
    stubApi({
      Viewer: signedInAs(TENANT),
      Reservation: reply.data({ booking: booking({ status: 'PENDING_PAYMENT' }) }),
      CancelReservation: reply.error(
        'CONFLICT',
        'Payment may already be processing. Check the booking again shortly.',
      ),
    });
    renderRoute(`/bookings/${BOOKING}`);

    await user.click(await main().findByRole('button', { name: 'Cancel hold' }));

    expect(await main().findByRole('alert')).toHaveTextContent('Payment may already be processing');
  });

  it('shows the landlord who is paying, without the tenant’s buttons', async () => {
    stubApi({
      Viewer: signedInAs(LANDLORD),
      Reservation: reply.data({ booking: booking({ status: 'PENDING_PAYMENT' }) }),
    });
    renderRoute(`/bookings/${BOOKING}`);

    expect(await main().findByText('Booking on your listing')).toBeVisible();
    expect(main().getByText(/The tenant is paying the deposit/)).toBeVisible();
    expect(main().getByText('Tenant').nextElementSibling).toHaveTextContent(TENANT.name);
    expect(main().queryByRole('button')).not.toBeInTheDocument();
    expect(main().getByRole('link', { name: 'All bookings' })).toHaveAttribute(
      'href',
      '/landlord/bookings',
    );
  });

  it('explains a refund after someone else reserved first', async () => {
    stubApi({
      Viewer: signedInAs(TENANT),
      Reservation: reply.data({ booking: booking({ status: 'REFUNDED' }) }),
    });
    renderRoute(`/bookings/${BOOKING}`);

    expect(await main().findByRole('heading', { level: 1, name: TITLE })).toBeVisible();
    expect(main().getByRole('status')).toHaveTextContent('Deposit refunded');
    expect(main().getByText(/your deposit was refunded in full/)).toBeVisible();
  });

  it('says a booking is unavailable when it is missing or someone else’s', async () => {
    stubApi({ Viewer: signedInAs(TENANT), Reservation: reply.data({ booking: null }) });
    renderRoute(`/bookings/${BOOKING}`);

    expect(
      await main().findByRole('heading', { level: 1, name: 'This booking isn’t available' }),
    ).toBeVisible();
    expect(main().getByRole('link', { name: 'See all bookings' })).toHaveAttribute(
      'href',
      '/bookings',
    );
  });
});
