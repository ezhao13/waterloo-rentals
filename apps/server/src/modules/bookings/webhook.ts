import type Stripe from 'stripe';
import type { RequestHandler } from 'express';
import type { Db } from '../../db/pool.js';
import type { BookingRow } from '../../db/types.js';
import type { AppDeps } from '../../deps.js';
import { UUID } from '../listings/cursor.js';
import { LISTINGS_VERSION } from '../listings/service.js';
import { expireListingHolds } from './service.js';
import { checkoutClient } from './stripe.js';

async function reconcileRefund(deps: AppDeps, stripe: Stripe, booking: string) {
  const finished = await deps.db.transaction().execute(async (tx) => {
    const task = await tx
      .selectFrom('booking_refunds')
      .selectAll()
      .where('booking_id', '=', booking)
      .forUpdate()
      .executeTakeFirst();
    if (!task || task.finished_at) return true;
    const key = 'refund:' + booking + ':' + task.attempt;
    // A crash may have lost Stripe's response. Its refund objects outlive idempotency keys.
    let refund: Stripe.Refund | undefined = task.refund_id
      ? await stripe.refunds.retrieve(task.refund_id)
      : undefined;
    if (!refund) {
      const existing = await stripe.refunds.list({
        payment_intent: task.payment_intent,
        limit: 100,
      });
      refund = existing.data.find(
        (r) => r.metadata?.bookingId === booking && r.metadata.attempt === String(task.attempt),
      );
      refund ??= await stripe.refunds.create(
        {
          payment_intent: task.payment_intent,
          metadata: { bookingId: booking, attempt: String(task.attempt) },
        },
        { idempotencyKey: key },
      );
    }
    if (refund.status === 'failed' || refund.status === 'canceled') {
      await tx
        .updateTable('booking_refunds')
        .set({ refund_id: null, attempt: task.attempt + 1 })
        .where('booking_id', '=', booking)
        .execute();
      return false;
    }
    const done = refund.status === 'succeeded';
    await tx
      .updateTable('booking_refunds')
      .set({ refund_id: refund.id, finished_at: done ? deps.now() : null })
      .where('booking_id', '=', booking)
      .execute();
    if (done)
      await tx
        .updateTable('bookings')
        .set({ status: 'REFUNDED', refunded_at: deps.now() })
        .where('id', '=', booking)
        .execute();
    return done;
  });
  if (!finished) throw new Error('Refund awaits settlement');
}

export async function reconcilePendingRefunds(deps: AppDeps) {
  const stripe = checkoutClient(deps.config);
  const pending = await deps.db
    .selectFrom('booking_refunds')
    .select('booking_id')
    .where('finished_at', 'is', null)
    .execute();
  const errors: unknown[] = [];
  for (const task of pending) {
    try {
      await reconcileRefund(deps, stripe, task.booking_id);
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length) throw new Error(errors.length + ' refunds still need reconciliation');
}

async function applyPayment(
  db: Db,
  row: BookingRow,
  session: Stripe.Checkout.Session,
  now: Date,
  eventId: string,
) {
  if (session.payment_status !== 'paid') return;
  const intent =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;
  if (
    !intent ||
    session.amount_total !== row.deposit_cents ||
    session.currency !== row.currency ||
    (row.stripe_payment_intent_id && row.stripe_payment_intent_id !== intent)
  ) {
    await db
      .insertInto('payment_review')
      .values({
        event_id: eventId,
        booking_id: row.id,
        session_id: session.id,
        payment_intent: intent ?? null,
        reason: 'Payment amount, currency or identity differs from the booking',
      })
      .execute();
    return;
  }
  if (row.status === 'CONFIRMED' || row.status === 'REFUNDED') return;
  const alreadyRefunding = await db
    .selectFrom('booking_refunds')
    .select('booking_id')
    .where('booking_id', '=', row.id)
    .executeTakeFirst();
  if (alreadyRefunding) return;
  await expireListingHolds(db, row.listing_id, now);
  // Every checkout and webhook locks this listing before acquiring active dates.
  const overlap = await db
    .selectFrom('bookings')
    .select('id')
    .where('listing_id', '=', row.listing_id)
    .where('id', '!=', row.id)
    .where('status', 'in', ['CONFIRMED', 'PENDING_PAYMENT'])
    .where('move_in', '<', row.move_out)
    .where('move_out', '>', row.move_in)
    .executeTakeFirst();
  const receipt = { stripe_checkout_session_id: session.id, stripe_payment_intent_id: intent };
  if (overlap) {
    await db
      .updateTable('bookings')
      .set({ ...receipt, status: 'EXPIRED' })
      .where('id', '=', row.id)
      .execute();
    await db
      .insertInto('booking_refunds')
      .values({ booking_id: row.id, payment_intent: intent })
      .execute();
  } else {
    await db
      .updateTable('bookings')
      .set({ ...receipt, status: 'CONFIRMED', confirmed_at: now })
      .where('id', '=', row.id)
      .execute();
  }
}

export function stripeWebhook(deps: AppDeps): RequestHandler {
  return async (req, res) => {
    const secret = deps.config.stripe?.webhookSecret;
    if (!secret) {
      res.sendStatus(503);
      return;
    }
    const stripe = checkoutClient(deps.config);
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(
        req.body as Buffer,
        req.get('stripe-signature') ?? '',
        secret,
      );
    } catch {
      res.sendStatus(400);
      return;
    }
    if (event.livemode) {
      res.sendStatus(400);
      return;
    }
    if (
      event.type !== 'checkout.session.completed' &&
      event.type !== 'checkout.session.expired' &&
      event.type !== 'checkout.session.async_payment_succeeded' &&
      event.type !== 'checkout.session.async_payment_failed'
    ) {
      res.sendStatus(200);
      return;
    }
    const session = event.data.object;
    const id = session.metadata?.bookingId;
    // Shared Stripe accounts may send events from other integrations.
    if (
      !id ||
      !UUID.test(id) ||
      session.client_reference_id !== id ||
      session.mode !== 'payment' ||
      session.livemode
    ) {
      res.sendStatus(200);
      return;
    }
    const updated = await deps.db.transaction().execute(async (tx) => {
      const marker = await tx
        .insertInto('stripe_events')
        .values({
          id: event.id,
          type: event.type,
          stripe_created_at: new Date(event.created * 1000),
        })
        .onConflict((oc) => oc.column('id').doNothing())
        .returning('id')
        .executeTakeFirst();
      if (!marker) return false;
      const ref = await tx
        .selectFrom('bookings')
        .select('listing_id')
        .where('id', '=', id)
        .executeTakeFirst();
      if (!ref) return false;
      await tx
        .selectFrom('listings')
        .select('id')
        .where('id', '=', ref.listing_id)
        .forUpdate()
        .executeTakeFirstOrThrow();
      const row = await tx
        .selectFrom('bookings')
        .selectAll()
        .where('id', '=', id)
        .forUpdate()
        .executeTakeFirstOrThrow();
      if (row.stripe_checkout_session_id && row.stripe_checkout_session_id !== session.id) {
        await tx
          .insertInto('payment_review')
          .values({
            event_id: event.id,
            booking_id: id,
            session_id: session.id,
            payment_intent:
              typeof session.payment_intent === 'string' ? session.payment_intent : null,
            reason: 'Unexpected Checkout Session for this booking',
          })
          .execute();
        return false;
      }
      if (
        event.type === 'checkout.session.expired' ||
        event.type === 'checkout.session.async_payment_failed'
      ) {
        await tx
          .updateTable('bookings')
          .set({ status: 'EXPIRED' })
          .where('id', '=', id)
          .where('status', '=', 'PENDING_PAYMENT')
          .execute();
      } else await applyPayment(tx, row, session, deps.now(), event.id);
      return true;
    });
    if (updated) await deps.cache.bumpVersion(LISTINGS_VERSION);
    await reconcileRefund(deps, stripe, id);
    res.sendStatus(200);
  };
}
