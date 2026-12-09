CREATE TABLE payment_review (
  event_id text PRIMARY KEY REFERENCES stripe_events(id),
  booking_id uuid NOT NULL REFERENCES bookings(id),
  session_id text NOT NULL,
  payment_intent text,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
