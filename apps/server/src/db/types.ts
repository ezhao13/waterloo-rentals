import type { ColumnType, Generated, Insertable, Selectable, Updateable } from 'kysely';

import type {
  BookingStatus,
  LaundryType,
  LeaseMonths,
  ListingStatus,
  ListingType,
  PropertyKind,
  Role,
} from '@wr/shared';

/**
 * Table types for Kysely. They mirror migrations/*.sql; the integration suite
 * checks the two agree (test/integration/schema.int.test.ts).
 *
 * Read conventions set by the pool's type parsers (db/pool.ts):
 *   timestamptz → Date · date → "YYYY-MM-DD" string · numeric/int8 → number
 */

type Timestamp = ColumnType<Date, Date | string, Date | string>;
type NullableTimestamp = ColumnType<
  Date | null,
  Date | string | null | undefined,
  Date | string | null
>;
type DefaultTimestamp = ColumnType<Date, Date | string | undefined, Date | string>;
type IsoDate = string;

export interface UsersTable {
  id: Generated<string>;
  google_sub: string | null;
  email: string;
  name: string;
  avatar_url: string | null;
  role: Role | null;
  is_demo: Generated<boolean>;
  created_at: DefaultTimestamp;
  updated_at: DefaultTimestamp;
}

export interface SessionsTable {
  id: string;
  user_id: string;
  expires_at: Timestamp;
  created_at: DefaultTimestamp;
  last_seen_at: DefaultTimestamp;
}

export interface ListingsTable {
  id: Generated<string>;
  landlord_id: string;
  title: string;
  description: string;
  listing_type: ListingType;
  property_kind: PropertyKind;
  bedrooms: number;
  bathrooms: number;
  rent_cents: number;
  deposit_cents: number;
  available_from: IsoDate;
  lease_months: LeaseMonths;
  furnished: Generated<boolean>;
  pets_allowed: Generated<boolean>;
  utilities_included: Generated<boolean>;
  parking: Generated<boolean>;
  laundry: Generated<LaundryType>;
  neighbourhood: string;
  street: string;
  lat: number;
  lng: number;
  status: Generated<ListingStatus>;
  /** pgvector text form "[0.1,0.2,…]"; written with pgvector's toSql(). */
  embedding: ColumnType<string | null, string | null | undefined, string | null>;
  embedding_model: string | null;
  embedding_hash: string | null;
  search_tsv: ColumnType<string, never, never>;
  published_at: NullableTimestamp;
  created_at: DefaultTimestamp;
  updated_at: DefaultTimestamp;
}

export interface BookingsTable {
  id: Generated<string>;
  listing_id: string;
  tenant_id: string;
  move_in: IsoDate;
  move_out: IsoDate;
  status: Generated<BookingStatus>;
  deposit_cents: number;
  currency: Generated<'cad'>;
  hold_expires_at: Timestamp;
  stripe_checkout_session_id: string | null;
  stripe_checkout_url: string | null;
  stripe_payment_intent_id: string | null;
  confirmed_at: NullableTimestamp;
  cancelled_at: NullableTimestamp;
  refunded_at: NullableTimestamp;
  created_at: DefaultTimestamp;
  updated_at: DefaultTimestamp;
}

export interface StripeEventsTable {
  id: string;
  type: string;
  stripe_created_at: Timestamp;
  processed_at: DefaultTimestamp;
}

export interface SchemaMigrationsTable {
  version: string;
  checksum: string;
  applied_at: DefaultTimestamp;
}

export interface Database {
  payment_review: {
    event_id: string;
    booking_id: string;
    session_id: string;
    payment_intent: string | null;
    reason: string;
    created_at: DefaultTimestamp;
  };
  booking_refunds: {
    booking_id: string;
    payment_intent: string;
    attempt: Generated<number>;
    refund_id: string | null;
    finished_at: NullableTimestamp;
  };
  users: UsersTable;
  sessions: SessionsTable;
  listings: ListingsTable;
  bookings: BookingsTable;
  stripe_events: StripeEventsTable;
  schema_migrations: SchemaMigrationsTable;
}

export type UserRow = Selectable<UsersTable>;
export type NewUser = Insertable<UsersTable>;
export type SessionRow = Selectable<SessionsTable>;
export type ListingRow = Selectable<ListingsTable>;
export type NewListing = Insertable<ListingsTable>;
export type ListingUpdate = Updateable<ListingsTable>;
export type BookingRow = Selectable<BookingsTable>;
export type NewBooking = Insertable<BookingsTable>;
