import { createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  providerServer,
  LOCAL_STRIPE_KEY,
  LOCAL_WEBHOOK_SECRET,
} from '../../../../e2e/fakes/providers.js';
import { insertListing, insertUser } from '../helpers/factories.js';
import { checkoutClient } from '../../src/modules/bookings/stripe.js';
import { createTestApp, gqlBody, type TestApp } from '../helpers/test-app.js';

const fake = providerServer({
  webhookUrl: 'http://localhost:4000/api/stripe/webhook',
  appOrigin: 'http://localhost:4000',
});
let app: TestApp;
let landlord: string;
let ownerCookie: string;
const reserve = 'mutation ($id:ID!){startCheckout(listingId:$id){url booking{id status}}}';
const get = 'query ($id:ID!){ booking(id:$id){status tenant{name} listing{title}} }';
const cancel = 'mutation ($id:ID!){cancelBooking(id:$id){status}}';
beforeAll(async () => {
  fake.listen(0, '127.0.0.1');
  await once(fake, 'listening');
  app = await createTestApp({
    STRIPE_SECRET_KEY: LOCAL_STRIPE_KEY,
    STRIPE_WEBHOOK_SECRET: LOCAL_WEBHOOK_SECRET,
    STRIPE_API_BASE: 'http://127.0.0.1:' + (fake.address() as AddressInfo).port,
  });
  landlord = (await insertUser(app.deps.db, { role: 'LANDLORD' })).id;
  ownerCookie = await app.sessionCookie(landlord);
});
afterAll(async () => {
  fake.closeAllConnections();
  await new Promise<void>((r) => fake.close(() => r()));
  await app?.close();
});
const newTenant = async () => app.sessionCookie((await insertUser(app.deps.db)).id);
async function open(id: string, cookie: string) {
  return gqlBody<{ startCheckout: { booking: { id: string }; url: string } }>(
    await app.graphql(reserve, { id }, { cookie }),
  );
}
async function completion(id: string, type = 'checkout.session.completed') {
  const row = await app.deps.db
    .selectFrom('bookings')
    .selectAll()
    .where('id', '=', id)
    .executeTakeFirstOrThrow();
  return JSON.stringify({
    id: 'evt_' + randomUUID(),
    type,
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    data: {
      object: {
        id: row.stripe_checkout_session_id,
        client_reference_id: id,
        metadata: { bookingId: id },
        mode: 'payment',
        livemode: false,
        payment_status: 'paid',
        payment_intent: 'pi_' + id,
        currency: 'cad',
        amount_total: row.deposit_cents,
      },
    },
  });
}
function deliver(body: string, secret = LOCAL_WEBHOOK_SECRET) {
  const t = Math.floor(Date.now() / 1000);
  const hash = createHmac('sha256', secret)
    .update(t + '.' + body)
    .digest('hex');
  return app.request
    .post('/api/stripe/webhook')
    .set('Content-Type', 'application/json')
    .set('Stripe-Signature', 't=' + t + ',v1=' + hash)
    .send(body);
}
describe('Checkout holds and signed payments', () => {
  it('serializes competing tenants, resumes the winner and deduplicates confirmation', async () => {
    const listing = await insertListing(app.deps.db, landlord);
    const cookies = await Promise.all([newTenant(), newTenant()]);
    const starts = await Promise.all(cookies.map((c) => open(listing.id, c)));
    const index = starts.findIndex((s) => s.data?.startCheckout);
    expect(starts.filter((s) => s.data?.startCheckout)).toHaveLength(1);
    expect(starts[1 - index]?.errors?.[0]?.extensions?.code).toBe('CONFLICT');
    const receipt = starts[index]!.data!.startCheckout;
    expect((await open(listing.id, cookies[index]!)).data?.startCheckout).toEqual(receipt);
    const id = receipt.booking.id;
    expect(
      gqlBody(await app.graphql(get, { id }, { cookie: cookies[1 - index] })).data?.booking,
    ).toBeNull();
    expect(
      gqlBody(await app.graphql(cancel, { id }, { cookie: cookies[1 - index] })).errors?.[0]
        ?.extensions?.code,
    ).toBe('NOT_FOUND');
    expect(
      gqlBody(await app.graphql(get, { id }, { cookie: ownerCookie })).data?.booking,
    ).toMatchObject({ status: 'PENDING_PAYMENT' });
    const body = await completion(id);
    await deliver(body, 'unrelated').expect(400);
    await Promise.all([deliver(body).expect(200), deliver(body).expect(200)]);
    await deliver(await completion(id, 'checkout.session.expired')).expect(200);
    expect(
      gqlBody(await app.graphql(get, { id }, { cookie: cookies[index] })).data?.booking,
    ).toMatchObject({ status: 'CONFIRMED' });
    const events = await app.deps.db
      .selectFrom('stripe_events')
      .select('id')
      .where('id', '=', (JSON.parse(body) as { id: string }).id)
      .execute();
    expect(events).toHaveLength(1);
  });
  it('expires checkout before cancellation and refunds a conflicting late payment once', async () => {
    const listing = await insertListing(app.deps.db, landlord);
    const first = await newTenant();
    const second = await newTenant();
    const id = (await open(listing.id, first)).data!.startCheckout.booking.id;
    expect(
      gqlBody(await app.graphql(cancel, { id }, { cookie: first })).data?.cancelBooking,
    ).toEqual({ status: 'CANCELLED' });
    expect((await open(listing.id, second)).data?.startCheckout.booking.id).toBeDefined();
    const body = await completion(id);
    await deliver(body).expect(200);
    await deliver(body).expect(200);
    expect(gqlBody(await app.graphql(get, { id }, { cookie: first })).data?.booking).toMatchObject({
      status: 'REFUNDED',
    });
    const task = await app.deps.db
      .selectFrom('booking_refunds')
      .selectAll()
      .where('booking_id', '=', id)
      .executeTakeFirstOrThrow();
    expect(task.finished_at).toBeInstanceOf(Date);
    expect(task.attempt).toBe(1);
    // Simulate a restart after the provider accepted the refund, before its ID was saved.
    await app.deps.db
      .updateTable('booking_refunds')
      .set({ finished_at: null, refund_id: null })
      .where('booking_id', '=', id)
      .execute();
    await deliver(body).expect(200);
    const recovered = await app.deps.db
      .selectFrom('booking_refunds')
      .select(['refund_id', 'finished_at'])
      .where('booking_id', '=', id)
      .executeTakeFirstOrThrow();
    expect(recovered.refund_id).toBe(task.refund_id);
    expect(recovered.finished_at).toBeInstanceOf(Date);
    const refunds = await checkoutClient(app.deps.config).refunds.list({
      payment_intent: 'pi_' + id,
    });
    expect(refunds.data.map((r) => r.id)).toEqual([task.refund_id]);
  });
  it('recovers a lost session response when the tenant cancels', async () => {
    const listing = await insertListing(app.deps.db, landlord);
    const cookie = await newTenant();
    const { booking, url } = (await open(listing.id, cookie)).data!.startCheckout;
    await app.deps.db
      .updateTable('bookings')
      .set({ stripe_checkout_session_id: null, stripe_checkout_url: null })
      .where('id', '=', booking.id)
      .execute();
    expect(
      gqlBody(await app.graphql(cancel, { id: booking.id }, { cookie })).data?.cancelBooking,
    ).toEqual({ status: 'CANCELLED' });
    const remote = await checkoutClient(app.deps.config).checkout.sessions.retrieve(
      new URL(url).pathname.split('/').pop()!,
    );
    expect(remote.status).toBe('expired');
  });
  it('rejects a stale checkout link and confirms a late payment if the term remains free', async () => {
    const listing = await insertListing(app.deps.db, landlord);
    const cookie = await newTenant();
    const { booking, url } = (await open(listing.id, cookie)).data!.startCheckout;
    const stripe = checkoutClient(app.deps.config);
    await stripe.checkout.sessions.expire(new URL(url).pathname.split('/').pop()!);
    await app.deps.db
      .updateTable('bookings')
      .set({ hold_expires_at: new Date(Date.now() + 60_000) })
      .where('id', '=', booking.id)
      .execute();
    expect((await open(listing.id, cookie)).errors?.[0]?.extensions?.code).toBe('CONFLICT');
    expect(
      gqlBody(await app.graphql(get, { id: booking.id }, { cookie })).data?.booking,
    ).toMatchObject({ status: 'EXPIRED' });
    await deliver(await completion(booking.id)).expect(200);
    expect(
      gqlBody(await app.graphql(get, { id: booking.id }, { cookie })).data?.booking,
    ).toMatchObject({ status: 'CONFIRMED' });
  });
  it('records a mismatched signed payment for review without confirming the booking', async () => {
    const listing = await insertListing(app.deps.db, landlord);
    const cookie = await newTenant();
    const id = (await open(listing.id, cookie)).data!.startCheckout.booking.id;
    const event = JSON.parse(await completion(id)) as {
      id: string;
      data: { object: { amount_total: number } };
    };
    event.data.object.amount_total += 1;
    await deliver(JSON.stringify(event)).expect(200);
    await deliver(JSON.stringify(event)).expect(200);
    expect(
      await app.deps.db
        .selectFrom('payment_review')
        .select(['booking_id', 'event_id'])
        .where('event_id', '=', event.id)
        .execute(),
    ).toEqual([{ booking_id: id, event_id: event.id }]);
    expect(gqlBody(await app.graphql(get, { id }, { cookie })).data?.booking).toMatchObject({
      status: 'PENDING_PAYMENT',
    });
  });
});
