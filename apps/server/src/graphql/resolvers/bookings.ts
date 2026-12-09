import { cancelBooking, effectiveBooking, startCheckout } from '../../modules/bookings/service.js';
import { UUID } from '../../modules/listings/cursor.js';
import { findListing } from '../../modules/listings/repository.js';
import { notFound } from '../errors.js';
import type {
  BookingResolvers,
  MutationResolvers,
  QueryResolvers,
} from '../generated/resolvers-types.js';
import { requireViewer } from './viewer.js';

export const bookingQueries: Pick<QueryResolvers, 'booking' | 'myBookings' | 'landlordBookings'> = {
  booking: async (_, { id }, ctx) => {
    const viewer = requireViewer(ctx);
    if (!UUID.test(id)) return null;
    const row = await ctx.deps.db
      .selectFrom('bookings as b')
      .innerJoin('listings as l', 'l.id', 'b.listing_id')
      .selectAll('b')
      .where('b.id', '=', id)
      .where((eb) =>
        eb.or([eb('b.tenant_id', '=', viewer.id), eb('l.landlord_id', '=', viewer.id)]),
      )
      .executeTakeFirst();
    return row ? effectiveBooking(row, ctx.deps.now()) : null;
  },
  myBookings: async (_, __, ctx) => {
    const rows = await ctx.deps.db
      .selectFrom('bookings')
      .selectAll()
      .where('tenant_id', '=', requireViewer(ctx).id)
      .orderBy('created_at', 'desc')
      .orderBy('id')
      .execute();
    return rows.map((r) => effectiveBooking(r, ctx.deps.now()));
  },
  landlordBookings: async (_, { listingId }, ctx) => {
    const owner = requireViewer(ctx).id;
    let query = ctx.deps.db
      .selectFrom('bookings as b')
      .innerJoin('listings as l', 'l.id', 'b.listing_id')
      .selectAll('b')
      .where('l.landlord_id', '=', owner);
    if (listingId != null) {
      if (
        !UUID.test(listingId) ||
        !(await ctx.deps.db
          .selectFrom('listings')
          .select('id')
          .where('id', '=', listingId)
          .where('landlord_id', '=', owner)
          .executeTakeFirst())
      )
        throw notFound('Listing');
      query = query.where('b.listing_id', '=', listingId);
    }
    return (await query.orderBy('b.created_at', 'desc').orderBy('b.id').execute()).map((r) =>
      effectiveBooking(r, ctx.deps.now()),
    );
  },
};
export const bookingMutations: Pick<MutationResolvers, 'startCheckout' | 'cancelBooking'> = {
  startCheckout: (_, { listingId }, ctx) =>
    startCheckout(ctx.deps, requireViewer(ctx).id, listingId),
  cancelBooking: (_, { id }, ctx) => cancelBooking(ctx.deps, requireViewer(ctx).id, id),
};
export const Booking: BookingResolvers = {
  listing: async (row, _, { deps }) => {
    const listing = await findListing(deps.db, row.listing_id, deps.now());
    if (!listing) throw notFound('Listing');
    return listing;
  },
  tenant: (row, _, { deps }) =>
    deps.db
      .selectFrom('users')
      .selectAll()
      .where('id', '=', row.tenant_id)
      .executeTakeFirstOrThrow(),
  moveIn: (row) => row.move_in,
  moveOut: (row) => row.move_out,
  depositCents: (row) => row.deposit_cents,
  holdExpiresAt: (row) => row.hold_expires_at,
  confirmedAt: (row) => row.confirmed_at,
  cancelledAt: (row) => row.cancelled_at,
  refundedAt: (row) => row.refunded_at,
  createdAt: (row) => row.created_at,
};
