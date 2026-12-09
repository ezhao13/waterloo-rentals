-- Persist the refund decision before calling Stripe. A redelivered payment event
-- must still refund after the competing reservation has ended.
CREATE TABLE booking_refunds (
  booking_id uuid PRIMARY KEY REFERENCES bookings(id),
  payment_intent text NOT NULL UNIQUE,
  attempt integer NOT NULL DEFAULT 1 CHECK (attempt > 0),
  refund_id text,
  finished_at timestamptz
);
