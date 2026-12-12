import { addDays, BOOKING, formatDate, leaseEndExclusive } from '@wr/shared';
import Stripe from 'stripe';
import { isExclusionViolation, isUniqueViolation } from '../../db/errors.js';
import type { Db } from '../../db/pool.js';
import type { BookingRow } from '../../db/types.js';
import type { AppDeps } from '../../deps.js';
import {
  conflict,
  forbidden,
  notFound,
  rateLimited,
  serviceUnavailable,
} from '../../graphql/errors.js';
import { UUID } from '../listings/cursor.js';
import { LISTINGS_VERSION } from '../listings/service.js';
import { checkoutClient } from './stripe.js';

export function effectiveBooking(row: BookingRow, now: Date): BookingRow {
  return row.status === 'PENDING_PAYMENT' && row.hold_expires_at <= now
    ? { ...row, status: 'EXPIRED' }
    : row;
}

export function expireListingHolds(db: Db, id: string, now: Date) {
  return db
    .updateTable('bookings')
    .set({ status: 'EXPIRED' })
    .where('listing_id', '=', id)
    .where('status', '=', 'PENDING_PAYMENT')
    .where('hold_expires_at', '<=', now)
    .execute();
}

async function createHold(deps: AppDeps, tenant: string, id: string) {
  // A previous hold for this tenant can be on a different property.
  await deps.db
    .updateTable('bookings')
    .set({ status: 'EXPIRED' })
    .where('tenant_id', '=', tenant)
    .where('status', '=', 'PENDING_PAYMENT')
    .where('hold_expires_at', '<=', deps.now())
    .execute();
  try {
    return await deps.db.transaction().execute(async (tx) => {
      const listing = await tx
        .selectFrom('listings')
        .select(['id', 'landlord_id', 'available_from', 'lease_months', 'deposit_cents', 'status'])
        .where('id', '=', id)
        .forUpdate()
        .executeTakeFirst();
      if (!listing || listing.status !== 'PUBLISHED') throw notFound('Listing');
      if (listing.landlord_id === tenant) throw forbidden('You cannot reserve your own listing.');
      const now = deps.now();
      await expireListingHolds(tx, id, now);
      const existing = await tx
        .selectFrom('bookings')
        .selectAll()
        .where('tenant_id', '=', tenant)
        .where('listing_id', '=', id)
        .where('status', '=', 'PENDING_PAYMENT')
        .executeTakeFirst();
      if (existing) {
        if (
          existing.move_in !== listing.available_from ||
          existing.move_out !== leaseEndExclusive(listing.available_from, listing.lease_months) ||
          existing.deposit_cents !== listing.deposit_cents
        )
          throw conflict('The listing changed. Cancel your existing hold before reserving again.');
        return existing;
      }
      return tx
        .insertInto('bookings')
        .values({
          listing_id: id,
          tenant_id: tenant,
          move_in: listing.available_from,
          move_out: leaseEndExclusive(listing.available_from, listing.lease_months),
          deposit_cents: listing.deposit_cents,
          hold_expires_at: new Date(now.getTime() + BOOKING.holdMinutes * 60_000),
        })
        .returningAll()
        .executeTakeFirstOrThrow();
    });
  } catch (error) {
    if (isExclusionViolation(error, 'bookings_no_overlap'))
      throw conflict('Someone else has already reserved this term or is completing checkout.');
    if (isUniqueViolation(error, 'bookings_one_pending_per_tenant'))
      throw conflict('Finish or cancel your existing reservation first.');
    throw error;
  }
}

/**
 * The name at the top of Stripe Checkout. Without it, Checkout shows the Stripe account's public
 * business name, which a sandbox can't set before activation.
 */
export const CHECKOUT_DISPLAY_NAME = 'Waterloo Rentals';

/** The lease as the listing shows it: first day to last day, both inclusive. */
export function checkoutTerm(moveIn: string, moveOutExclusive: string): string {
  return 'Lease ' + formatDate(moveIn) + ' – ' + formatDate(addDays(moveOutExclusive, -1));
}

/** The amount, dates, product label and absolute expiry stay identical across retries. */
export function sessionParameters(
  row: BookingRow,
  origin: string,
): Stripe.Checkout.SessionCreateParams {
  return {
    mode: 'payment',
    branding_settings: { display_name: CHECKOUT_DISPLAY_NAME },
    allowed_payment_method_types: ['card'],
    client_reference_id: row.id,
    metadata: { bookingId: row.id },
    success_url: origin + '/bookings/' + row.id,
    cancel_url: origin + '/bookings/' + row.id,
    expires_at:
      Math.floor(row.hold_expires_at.getTime() / 1000) -
      (BOOKING.holdMinutes - BOOKING.checkoutSessionMinutes) * 60,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: row.currency,
          unit_amount: row.deposit_cents,
          product_data: {
            name: 'Rental holding deposit',
            description: checkoutTerm(row.move_in, row.move_out),
          },
        },
      },
    ],
  };
}

export async function startCheckout(deps: AppDeps, tenant: string, id: string) {
  if (!UUID.test(id)) throw notFound('Listing');
  const limit = await deps.limiter.hit(
    { name: 'checkout', limit: deps.config.rateLimits.checkoutPer10Min, windowMs: 600000 },
    tenant,
  );
  if (!limit.allowed) throw rateLimited(limit.retryAfterMs);
  const stripe = checkoutClient(deps.config);
  const row = await createHold(deps, tenant, id);
  if (row.stripe_checkout_url && row.stripe_checkout_session_id) {
    const deadline = sessionParameters(row, deps.config.appOrigin).expires_at!;
    if (deps.now().getTime() < deadline * 1000)
      return { booking: row, url: row.stripe_checkout_url };
    const remote = await stripe.checkout.sessions.retrieve(row.stripe_checkout_session_id);
    if (remote.status === 'complete')
      return { booking: row, url: deps.config.appOrigin + '/bookings/' + row.id };
    if (remote.status === 'open' && remote.expires_at * 1000 > deps.now().getTime())
      return { booking: row, url: row.stripe_checkout_url };
    if (remote.status === 'expired') {
      await deps.db
        .updateTable('bookings')
        .set({ status: 'EXPIRED' })
        .where('id', '=', row.id)
        .where('status', '=', 'PENDING_PAYMENT')
        .execute();
      await deps.cache.bumpVersion(LISTINGS_VERSION);
    }
    throw conflict('This checkout session has ended. Start a new reservation.');
  }
  await deps.cache.bumpVersion(LISTINGS_VERSION);
  let session;
  try {
    session = await stripe.checkout.sessions.create(sessionParameters(row, deps.config.appOrigin), {
      idempotencyKey: 'checkout-session:' + row.id,
    });
  } catch (error) {
    if (error instanceof Stripe.errors.StripeInvalidRequestError && error.statusCode === 400) {
      await deps.db
        .updateTable('bookings')
        .set({ status: 'CANCELLED', cancelled_at: deps.now() })
        .where('id', '=', row.id)
        .where('status', '=', 'PENDING_PAYMENT')
        .where('stripe_checkout_session_id', 'is', null)
        .execute();
      await deps.cache.bumpVersion(LISTINGS_VERSION);
    }
    throw serviceUnavailable('Checkout could not open. Please try again.');
  }
  if (!session.url || session.livemode) throw serviceUnavailable('Checkout is unavailable.');
  const booking = await deps.db
    .updateTable('bookings')
    .set({ stripe_checkout_session_id: session.id, stripe_checkout_url: session.url })
    .where('id', '=', row.id)
    .where('status', '=', 'PENDING_PAYMENT')
    .where('hold_expires_at', '>', deps.now())
    .where((eb) =>
      eb.or([
        eb('stripe_checkout_session_id', 'is', null),
        eb('stripe_checkout_session_id', '=', session.id),
      ]),
    )
    .returningAll()
    .executeTakeFirst();
  if (!booking) throw conflict('This hold has ended. Check your bookings for its status.');
  return { booking, url: session.url };
}

export async function cancelBooking(deps: AppDeps, tenant: string, id: string) {
  if (!UUID.test(id)) throw notFound('Booking');
  const owned = deps.db
    .selectFrom('bookings')
    .selectAll()
    .where('id', '=', id)
    .where('tenant_id', '=', tenant);
  const row = await owned.executeTakeFirst();
  if (!row) throw notFound('Booking');
  if (row.status === 'CANCELLED' || row.status === 'EXPIRED') return row;
  if (row.status !== 'PENDING_PAYMENT') throw conflict('Only unpaid holds can be cancelled.');
  if (row.stripe_checkout_session_id || row.hold_expires_at > deps.now()) {
    const stripe = checkoutClient(deps.config);
    let sessionId = row.stripe_checkout_session_id;
    if (!sessionId) {
      // Recover a provider response lost between session creation and our database write.
      try {
        sessionId = (
          await stripe.checkout.sessions.create(sessionParameters(row, deps.config.appOrigin), {
            idempotencyKey: 'checkout-session:' + row.id,
          })
        ).id;
      } catch (error) {
        if (!(error instanceof Stripe.errors.StripeInvalidRequestError && error.statusCode === 400))
          throw error;
      }
    }
    if (sessionId) {
      try {
        await stripe.checkout.sessions.expire(sessionId);
      } catch {
        const remote = await stripe.checkout.sessions.retrieve(sessionId);
        if (remote.status !== 'expired')
          throw conflict('Payment may already be processing. Check the booking again shortly.');
      }
    }
  }
  const changed = await deps.db
    .updateTable('bookings')
    .set({ status: 'CANCELLED', cancelled_at: deps.now() })
    .where('id', '=', id)
    .where('tenant_id', '=', tenant)
    .where('status', 'in', ['PENDING_PAYMENT', 'EXPIRED'])
    .where('stripe_payment_intent_id', 'is', null)
    .returningAll()
    .executeTakeFirst();
  if (changed) await deps.cache.bumpVersion(LISTINGS_VERSION);
  return changed ?? (await owned.executeTakeFirstOrThrow());
}
