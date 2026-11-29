-- 0001_init: users, sessions, listings, bookings and processed Stripe events.
-- Applied migrations are immutable: change the schema with a new numbered file.

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TYPE user_role AS ENUM ('TENANT', 'LANDLORD');
CREATE TYPE listing_type AS ENUM ('ENTIRE_PLACE', 'PRIVATE_ROOM');
CREATE TYPE property_kind AS ENUM ('APARTMENT', 'HOUSE', 'TOWNHOUSE', 'CONDO', 'BASEMENT');
CREATE TYPE laundry_type AS ENUM ('IN_UNIT', 'IN_BUILDING', 'NONE');
CREATE TYPE listing_status AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE booking_status AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'EXPIRED', 'CANCELLED', 'REFUNDED');

CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END
$$;

-- ── users ───────────────────────────────────────────────────────────────────
CREATE TABLE users (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Google's stable account id; null for seeded demo landlords who never sign in.
  google_sub  text UNIQUE,
  email       citext NOT NULL UNIQUE,
  name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  avatar_url  text CHECK (avatar_url IS NULL OR avatar_url LIKE 'https://%'),
  -- Chosen once during onboarding; null until then.
  role        user_role,
  is_demo     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── sessions ────────────────────────────────────────────────────────────────
-- id is the SHA-256 (hex) of the random cookie token; the token itself is never stored.
CREATE TABLE sessions (
  id            text PRIMARY KEY CHECK (id ~ '^[0-9a-f]{64}$'),
  user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at    timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);
CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);

-- ── listings ────────────────────────────────────────────────────────────────
CREATE TABLE listings (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id         uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  title               text NOT NULL CHECK (char_length(title) BETWEEN 8 AND 120),
  description         text NOT NULL CHECK (char_length(description) BETWEEN 40 AND 4000),
  listing_type        listing_type NOT NULL,
  property_kind       property_kind NOT NULL,
  -- 0 = studio. For a private room this is the whole unit's bedroom count.
  bedrooms            smallint NOT NULL CHECK (bedrooms BETWEEN 0 AND 8),
  bathrooms           numeric(3, 1) NOT NULL
                        CHECK (bathrooms BETWEEN 0.5 AND 6 AND bathrooms * 2 = trunc(bathrooms * 2)),
  rent_cents          integer NOT NULL CHECK (rent_cents BETWEEN 20000 AND 1000000),
  -- Ontario's Residential Tenancies Act caps a rent deposit at one month's rent.
  deposit_cents       integer NOT NULL
                        CHECK (deposit_cents BETWEEN 5000 AND 200000 AND deposit_cents <= rent_cents),
  available_from      date NOT NULL,
  lease_months        smallint NOT NULL CHECK (lease_months IN (4, 8, 12)),
  furnished           boolean NOT NULL DEFAULT false,
  pets_allowed        boolean NOT NULL DEFAULT false,
  utilities_included  boolean NOT NULL DEFAULT false,
  parking             boolean NOT NULL DEFAULT false,
  laundry             laundry_type NOT NULL DEFAULT 'NONE',
  neighbourhood       text NOT NULL CHECK (neighbourhood ~ '^[a-z]+(-[a-z]+)*$'),
  -- Approximate location only ("Lester St near Columbia St W"); never a unit address.
  street              text NOT NULL CHECK (char_length(street) BETWEEN 3 AND 120),
  -- Neighbourhood centroid plus deterministic jitter, bounded to Waterloo Region.
  lat                 double precision NOT NULL CHECK (lat BETWEEN 43.32 AND 43.56),
  lng                 double precision NOT NULL CHECK (lng BETWEEN -80.65 AND -80.35),
  status              listing_status NOT NULL DEFAULT 'DRAFT',
  embedding           vector(1536),
  embedding_model     text,
  -- SHA-256 of the text that was embedded, so unchanged listings are not re-embedded.
  embedding_hash      text,
  search_tsv          tsvector GENERATED ALWAYS AS (
                        setweight(to_tsvector('english', title), 'A')
                        || setweight(to_tsvector('english', description), 'B')
                        || setweight(
                             to_tsvector('english', street || ' ' || replace(neighbourhood, '-', ' ')),
                             'C'
                           )
                      ) STORED,
  published_at        timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT listings_private_room_has_bedroom
    CHECK (listing_type <> 'PRIVATE_ROOM' OR bedrooms >= 1),
  CONSTRAINT listings_embedding_complete
    CHECK ((embedding IS NULL) = (embedding_model IS NULL) AND (embedding IS NULL) = (embedding_hash IS NULL))
);
CREATE TRIGGER listings_set_updated_at BEFORE UPDATE ON listings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX listings_status_available_idx ON listings (status, available_from);
CREATE INDEX listings_landlord_idx ON listings (landlord_id, created_at DESC);
CREATE INDEX listings_embedding_hnsw_idx ON listings USING hnsw (embedding vector_cosine_ops);
CREATE INDEX listings_search_tsv_idx ON listings USING gin (search_tsv);

-- ── bookings ────────────────────────────────────────────────────────────────
CREATE TABLE bookings (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id                  uuid NOT NULL REFERENCES listings (id) ON DELETE RESTRICT,
  tenant_id                   uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  move_in                     date NOT NULL,
  -- Exclusive: the lease covers [move_in, move_out).
  move_out                    date NOT NULL,
  status                      booking_status NOT NULL DEFAULT 'PENDING_PAYMENT',
  deposit_cents               integer NOT NULL CHECK (deposit_cents > 0),
  currency                    text NOT NULL DEFAULT 'cad' CHECK (currency = 'cad'),
  hold_expires_at             timestamptz NOT NULL,
  stripe_checkout_session_id  text UNIQUE,
  stripe_checkout_url         text,
  stripe_payment_intent_id    text UNIQUE,
  confirmed_at                timestamptz,
  cancelled_at                timestamptz,
  refunded_at                 timestamptz,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bookings_dates_ordered CHECK (move_out > move_in),
  CONSTRAINT bookings_confirmed_has_timestamp
    CHECK (status <> 'CONFIRMED' OR confirmed_at IS NOT NULL),
  -- The double-booking guard: no two active bookings of one listing may overlap.
  -- Enforced by the database, so it holds under any concurrency (SQLSTATE 23P01).
  CONSTRAINT bookings_no_overlap EXCLUDE USING gist (
    listing_id WITH =,
    daterange(move_in, move_out, '[)') WITH &&
  ) WHERE (status IN ('PENDING_PAYMENT', 'CONFIRMED'))
);
CREATE TRIGGER bookings_set_updated_at BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX bookings_tenant_idx ON bookings (tenant_id, created_at DESC);
CREATE INDEX bookings_listing_idx ON bookings (listing_id, move_in);
CREATE INDEX bookings_pending_hold_idx ON bookings (hold_expires_at) WHERE status = 'PENDING_PAYMENT';
-- A tenant has at most one checkout in progress, which bounds how many listings
-- one account can hold at a time.
CREATE UNIQUE INDEX bookings_one_pending_per_tenant ON bookings (tenant_id)
  WHERE status = 'PENDING_PAYMENT';

-- ── stripe_events ───────────────────────────────────────────────────────────
-- Webhook de-duplication: a row is inserted in the same transaction as the
-- booking change the event causes, so a redelivered event is a no-op.
CREATE TABLE stripe_events (
  id                 text PRIMARY KEY CHECK (id LIKE 'evt\_%'),
  type               text NOT NULL,
  stripe_created_at  timestamptz NOT NULL,
  processed_at       timestamptz NOT NULL DEFAULT now()
);
