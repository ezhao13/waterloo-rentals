import { describe, expect, it } from 'vitest';

import type { BookingRow } from '../../db/types.js';
import { CHECKOUT_DISPLAY_NAME, checkoutTerm, sessionParameters } from './service.js';

const holdExpiresAt = new Date('2026-12-12T08:25:00Z');
const row: BookingRow = {
  id: '6f1c9c56-6d2f-4a4a-9a39-1d0f1c2b3a4d',
  listing_id: '1c674584-cb94-86c9-b00e-c68493cdb133',
  tenant_id: 'f8dfc03f-0000-4000-8000-000000000000',
  move_in: '2027-09-01',
  move_out: '2028-05-01',
  status: 'PENDING_PAYMENT',
  deposit_cents: 95_000,
  currency: 'cad',
  hold_expires_at: holdExpiresAt,
  stripe_checkout_session_id: null,
  stripe_checkout_url: null,
  stripe_payment_intent_id: null,
  confirmed_at: null,
  cancelled_at: null,
  refunded_at: null,
  created_at: holdExpiresAt,
  updated_at: holdExpiresAt,
};

describe('Checkout session parameters', () => {
  it('shows the lease the way the listing does, ending on its last day', () => {
    expect(checkoutTerm('2027-09-01', '2028-05-01')).toBe('Lease Sep 1, 2027 – Apr 30, 2028');
    expect(checkoutTerm('2027-01-01', '2027-05-01')).toBe('Lease Jan 1, 2027 – Apr 30, 2027');
  });

  it('names the site at the top of Checkout and describes the deposit', () => {
    const params = sessionParameters(row, 'https://waterloo-rentals.vercel.app');

    expect(params.branding_settings).toEqual({ display_name: CHECKOUT_DISPLAY_NAME });
    expect(CHECKOUT_DISPLAY_NAME).toBe('Waterloo Rentals');
    expect(params.line_items).toEqual([
      {
        quantity: 1,
        price_data: {
          currency: 'cad',
          unit_amount: 95_000,
          product_data: {
            name: 'Rental holding deposit',
            description: 'Lease Sep 1, 2027 – Apr 30, 2028',
          },
        },
      },
    ]);
    expect(params.success_url).toBe('https://waterloo-rentals.vercel.app/bookings/' + row.id);
  });

  it('builds identical parameters for a retry of the same booking', () => {
    const origin = 'https://waterloo-rentals.vercel.app';
    expect(sessionParameters(row, origin)).toEqual(sessionParameters({ ...row }, origin));
  });
});
