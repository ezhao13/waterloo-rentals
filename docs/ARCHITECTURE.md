# Architecture

Waterloo Rentals is one TypeScript codebase that ships as one origin: a React single-page app and
an Express server that hosts the GraphQL API, the Google sign-in routes and the Stripe webhook.
PostgreSQL holds everything that must be correct. Redis holds things that can be lost.

```
 Browser ── React 19 · React Router · TanStack Query · generated GraphQL types
    │  same origin: /api/graphql · /api/auth/* · /api/stripe/webhook · /api/health
    ▼
 Express ── security headers · request IDs · body limits · sliding-window rate limits
    │
    ├─ GraphQL Yoga ── @auth/@public on every root field ── services ── Kysely ──► PostgreSQL 17
    │                                                                              pgvector, btree_gist
    ├─ Google OAuth (code + state + PKCE) ── session rows in PostgreSQL
    ├─ Stripe Checkout (test mode) ◄── signed webhook ── stripe_events de-duplication
    ├─ OpenAI: one function call per new query + text embeddings
    └─ Redis ── parse, embedding and result caches · rate-limit windows · AI budget
```

Locally, Vite serves the app and proxies the API paths. The Docker image serves both from Express.
On Vercel, the static files come from the CDN and the same paths route to a single Node function
(`npm run build:vercel` writes the Build Output API layout).

| Location | Role |
| --- | --- |
| `packages/shared` | Zod schemas for search filters and listing input, lease-term arithmetic, campus coordinates. The client and server import the same rules. |
| `apps/server` | Express app, GraphQL schema and resolvers, `modules/*` services, SQL migrations, seed data |
| `apps/web` | Pages, components, typed GraphQL documents, component tests |
| `e2e` | Playwright journeys with axe checks, plus local stand-ins for the OpenAI and Stripe APIs |

## R1: a typed API with roles enforced on the server

**Why GraphQL.** A listing page needs the listing, its landlord's public profile, its lease facts
and whether the term is free. The landlord dashboard needs a different slice of the same objects.
One schema gives each screen exactly its fields in one request. Code generation turns the schema
and every client document into TypeScript types, so a renamed field fails `npm run typecheck` in
both apps. CI runs `codegen:check` so the generated files can't drift. [Schema](../apps/server/schema.graphql)

**Sign-in.** Google's authorization-code flow runs on the server with `state` and PKCE. The session
is a random token in an `HttpOnly`, `SameSite=Lax` cookie, and only a hash of it is stored in
PostgreSQL. A first-time user picks a role (tenant or landlord) before reaching role-gated pages.
Development sign-in exists only when `ENABLE_DEV_LOGIN` is set outside production.

**Authorization.** Every `Query` and `Mutation` field carries exactly one of `@public` or
`@auth(requires: [...])`, and a unit test fails if a field has neither. The directive wraps the
resolver, so the role check runs before any service code. Services then narrow by ownership: a
landlord sees bookings only on their own listings, and a booking is visible only to its tenant and
the listing's landlord. [Directive](../apps/server/src/graphql/directives.ts) · [RBAC integration tests](../apps/server/test/integration/rbac.int.test.ts)

## R2: from a sentence to listings

```
"furnished room near Laurier under $900 for fall"
   │ 1. OpenAI function call (one tool, strict JSON schema)       cached 1 day per model + Waterloo date
   ▼
 { furnished: true, near: "LAURIER", maxRent: 900, term: "FALL" }
   │ 2. Zod validation with shared bounds (price, beds, distance, term, sort)
   ▼
 3. Kysely builds fixed SQL; values are bound as parameters      hard filters first
   │ 4. Rank: pgvector cosine distance on the query embedding,     embedding cached 30 days
   │    then full-text rank, then stable tie-breakers
   ▼
 listing IDs                                                       cached 2 minutes per data version
```

The model never writes SQL. It can only fill a fixed set of typed fields, and anything outside the
shared bounds is rejected before a query is built. Each filter maps to a hand-written SQL expression
with bound parameters, so there is no string concatenation to inject into. The parsed filters are
shown back as removable chips, and the URL carries them, so a result page can be shared or edited.

Structured searches (chips and form controls) skip the model entirely. If the key is missing, the
provider fails or the daily budget is spent, a rule-based parser reads what it can from the sentence
and results are ranked by keywords. If only the embedding fails, the model's filters still apply and
ranking drops to keywords. The page says which happened. The parser cache key includes the Waterloo calendar date, because "next term" means
something different next month. [Search service](../apps/server/src/modules/search/service.ts) · [Ranking SQL](../apps/server/src/modules/search/ranking.ts)

Embeddings are computed from a hash of the listing text and tagged with the model that made them.
The backfill (`npm run db:embed`) only re-embeds changed text, and ranking ignores vectors from a
different model. Map locations are neighbourhood-level approximations, never a street address.

## R3: a deposit that can't double-book a term

```
                 startCheckout                 checkout.session.completed
   (available) ───────────────► PENDING_PAYMENT ─────────────────────────► CONFIRMED
                                 │  35-min hold │
          hold lapses / expired  │              │ cancelBooking (tenant)
                                 ▼              ▼
                              EXPIRED       CANCELLED

   late payment, dates now held by someone else ─► refund obligation ─► REFUNDED
```

**The database is the referee.** Two rules in PostgreSQL make a double booking impossible however
requests interleave:

- `bookings_no_overlap`: an `EXCLUDE USING gist` constraint on `(listing_id, daterange(move_in, move_out))`
  for rows that are `PENDING_PAYMENT` or `CONFIRMED`. Two live bookings can't overlap.
- `bookings_one_pending_per_tenant`: a partial unique index, so a tenant holds one checkout at a time.

`startCheckout` locks the listing row first (`SELECT … FOR UPDATE`), so concurrent attempts queue
instead of racing inside the constraint check. It clears lapsed holds, then reuses the tenant's own
live hold or creates a new one with a snapshot of the lease dates and deposit. The Stripe Checkout
Session is created with a booking-scoped idempotency key, card payments only, and an expiry fixed at
31 minutes from the hold's start, so the hold always outlives the session. Repeated clicks return the
same session. [Checkout service](../apps/server/src/modules/bookings/service.ts)

**Idempotent webhooks.** The webhook verifies `Stripe-Signature` against the raw body, then in one
transaction:

1. inserts the event ID into `stripe_events` (`ON CONFLICT DO NOTHING`); a duplicate delivery stops here;
2. locks the listing and the booking;
3. checks the session ID, amount, currency and test mode against the booking;
4. applies the transition with a conditional `UPDATE … WHERE status = …`.

An error rolls back the event row too, so Stripe's retry gets a clean second attempt. An expired
event that arrives after a confirmation leaves the booking confirmed. A signed event that doesn't
match its booking is recorded in `payment_review` instead of changing state.

**The late-payment edge.** A tenant can pay after their hold lapsed. If the dates are still free the
booking is confirmed. If another tenant now holds them, the first transaction records a refund
obligation. A second transaction locks it, asks Stripe whether a refund already exists for that
booking and attempt, and creates one with a stable idempotency key if not. The booking becomes
`REFUNDED` only after Stripe reports success. Redeliveries and `scripts/reconcile-refunds.ts` resume
interrupted work. [Webhook](../apps/server/src/modules/bookings/webhook.ts) · [Checkout integration tests](../apps/server/test/integration/checkout.int.test.ts)

The return page never trusts the redirect. It reads the booking and polls every three seconds while
payment is pending, so the status changes when the webhook lands.

## R4: caching, rate limits, packaging and CI

**Redis is optional for correctness.** Every cache read falls back to computing the answer, and
the rate limiter falls back to an in-process window if Redis is unreachable. Listing and booking
writes bump a shared data version, and cached result IDs are keyed on it, so a stale result list
is never served after a change. The server still loads current listing rows for the IDs it returns.

| Key | Holds | Lifetime |
| --- | --- | --- |
| parse | model output for a normalized query, model and date | 1 day |
| embedding | query vector for a normalized query and model | 30 days |
| results | ranked listing IDs for a filter set and data version | 2 minutes |
| rate limits | sliding-window logs per rule and identity | the window |

**Rate limits** use a sliding-window log in a Redis sorted set, scored by Redis server time and
updated in one Lua script, so serverless instances agree and two requests can't both take the last
slot. The identity is the user ID when signed in, otherwise a salted hash of the client IP. Defaults, all configurable through the
environment:

| Rule | Default |
| --- | --- |
| Auth routes | 20 per 10 minutes |
| GraphQL requests | 300 per minute |
| Starting checkout | 10 per 10 minutes |
| Model-backed searches | 10 per minute and 100 per day per identity |
| Model calls, site-wide | `AI_DAILY_BUDGET` (default 1,500) per rolling day |

GraphQL also limits body size, depth, aliases and query complexity.

**Packaging.** The multi-stage Dockerfile builds both apps and runs them as a non-root user. On
Vercel the same server bundle runs as one function behind the static app.

**CI** (GitHub Actions) runs four jobs on every push and pull request:

- lint, type-check, formatting, codegen drift, unit and component tests, both builds and the Vercel output;
- GraphQL integration tests against PostgreSQL and Redis service containers, Playwright journeys with axe at 375, 768 and 1280 pixels, and a smoke test of the production Docker image;
- `npm audit` (runtime dependencies fail on moderate, tooling on high) and registry signature checks;
- a gitleaks scan of the full history.

[CI workflow](../.github/workflows/ci.yml)

## Operations

The HTTP layer sets a strict content security policy (images only from the site itself,
OpenStreetMap tiles and Google avatars) and the usual hardening headers. Request logs carry the path and a request ID. Query
strings, cookies and authorization headers are left out. `/api/health` reports PostgreSQL and Redis
separately.

## Trade-offs

- **Refund reconciliation runs inside the webhook request.** It holds a database lock across one
  bounded Stripe call so competing deliveries agree on the outcome. A busier site would move
  obligations to a queue and a worker.
- **Embeddings refresh in a batch, not on write.** Editing a listing updates keyword ranking at once
  but semantic ranking only after `db:embed` runs. That keeps model calls off the request path.
- **One function on Vercel.** One bundle serves every API path, which keeps routing and deployment
  simple. Every route pays the same cold start, which per-route functions could trim.
- **Provider stand-ins.** Local and CI runs use fakes that speak the OpenAI and Stripe wire formats
  and sign webhooks the way Stripe does. They prove the contracts, not the live accounts, so the
  deployed site still needs the smoke checks in [DEPLOY.md](DEPLOY.md). [Fakes](../e2e/fakes/providers.ts)
