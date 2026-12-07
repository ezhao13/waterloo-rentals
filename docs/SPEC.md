# Spec: Waterloo Rentals — V1

> Status: approved for build (owner delegated all coding, architecture and design decisions).
> Source of truth for *what* we build. `docs/PLAN.md` tracks *progress*; `docs/ARCHITECTURE.md`
> explains *why* (written at the end of the build).

## 1. Objective

Waterloo Rentals is a **demo** rental marketplace for Waterloo, Ontario. Tenants (mostly students
and co-op workers) search in plain English ("2-bed under $1000 near campus"), open a listing and
reserve it by paying a holding deposit through Stripe Checkout. Landlords publish and manage
listings and see deposits on their units.

It is a portfolio project. Each line of the resume entry below has to be literally true of the code
and easy to defend in an interview:

| # | Resume claim | What makes it true (verifiable) |
|---|---|---|
| R1 | React/TypeScript frontend and a **typed GraphQL API** on Node.js and PostgreSQL, with **Google OAuth** and **role-based access** for tenants and landlords | Vite + React 19 + TS SPA; GraphQL Yoga on Node 24 with SDL-first schema and **GraphQL Code Generator** types on both server (resolver signatures) and client (typed documents); Postgres via Kysely; Google OAuth 2.0 Authorization Code + PKCE with server-side sessions; `@auth(requires: [...])` / `@public` directives on **every** root field, enforced by a test, plus ownership checks in services |
| R2 | **AI search** using **OpenAI function calling** that turns queries into **schema-validated filters** run as **parameterized SQL**, ranked by **pgvector** semantic similarity | One forced, `strict` function call returns filter arguments → validated by a Zod schema (bounds, enums, dates) → compiled by Kysely into parameterized SQL (no string interpolation of model output, asserted by unit tests) → `ORDER BY embedding <=> $query_embedding` on a pgvector HNSW-indexed column |
| R3 | **Stripe Checkout** for booking deposits, using **idempotent webhooks** to prevent **double-bookings** | Hosted Checkout Session (test mode) per booking hold; webhook verifies the signature over the raw body, de-duplicates on `event.id` inside the same DB transaction as the state change, uses guarded state transitions, and a Postgres `EXCLUDE USING gist` constraint makes overlapping active bookings impossible; late/conflicting payments are refunded with an idempotency key |
| R4 | **Redis caching and rate limiting** on AI search; shipped with **Docker** and **GitHub Actions CI** | Redis caches parsed filters, query embeddings and result pages (versioned keys); a Lua sliding-window limiter guards AI search and auth; `docker compose` runs the full local stack and a production `Dockerfile` is built and smoke-tested in CI; CI runs lint, type-check, unit, integration, E2E, build, dependency audit and secret scan on every push |

**Success** = all four rows demonstrably true, the app deployed on Vercel at
`https://waterloo-rentals.is-a.dev`, with a sample-listing disclosure beside each deposit, accessible (WCAG 2.2 AA) and
visually distinct from template UIs.

### Users and core flows

* **Visitor (signed out)** — search, browse, open listings. AI search allowed but rate-limited per IP.
* **Tenant** — everything a visitor can do, plus reserve a listing (deposit), see/cancel own holds, see own bookings.
* **Landlord** — create, edit, publish/unpublish own listings; see bookings and deposit status on own listings. Cannot reserve.
* A user signs in with Google; on first sign-in they choose a role (tenant or landlord). Role can be switched from the account page (demo affordance; authorization is evaluated per request, so a switch takes effect immediately).

Flows:
1. **Search** `/` → type a query → see how it was interpreted as removable filter tokens → ranked results → open listing.
2. **Listing** `/listings/:id` → facts, description, generated floor-plan drawing, approximate-location map, term, deposit, availability → **Reserve**.
3. **Reserve** → (sign in as tenant if needed) → server places a 35-minute hold and creates a Stripe Checkout Session → hosted Checkout (test card) → return to `/bookings/:id` which shows *Confirming…* until the webhook confirms → *Confirmed*.
4. **Tenant bookings** `/bookings` — list with statuses; pending holds can be cancelled.
5. **Landlord dashboard** `/landlord` — own listings (status, availability, bookings) → create `/landlord/listings/new`, edit `/landlord/listings/:id/edit`.
6. **About** `/about` — reserving, floor plans, search and sign-in. The listing's lease panel explains that the place is a sample and no money changes hands. Show test-card instructions beside Reserve when Checkout is available.

## 2. Tech stack (pinned majors)

| Layer | Choice | Notes |
|---|---|---|
| Runtime | Node.js 24 LTS | `engines.node = "24.x"` |
| Language | TypeScript 6.0 (`strict`) | TS 7 (native) is not yet supported by typescript-eslint (<6.1) |
| Monorepo | npm workspaces | `apps/web`, `apps/server`, `packages/shared`, `e2e` |
| Frontend | React 19.3, Vite 8, React Router 8 (data router), TanStack Query 5 | CSS Modules + design tokens; no UI kit |
| GraphQL server | GraphQL Yoga 6 inside Express 5, graphql-js 16 | SDL-first (`typedefs.ts`; `apps/server/schema.graphql` is generated from it for review) + `@graphql-tools/schema` |
| GraphQL types | GraphQL Code Generator 8 | `typescript-resolvers` (server) + `client-preset` with `documentMode: 'string'` (web) |
| DB | PostgreSQL 17 + pgvector (Neon free tier in prod) | `pg` driver, Kysely query builder, plain-SQL migrations |
| Cache / limits | Redis (Upstash free tier in prod) via `ioredis` | Lua sliding-window limiter, JSON cache |
| AI | OpenAI **Responses API** (`openai` SDK v7): `gpt-6-luna` with `reasoning.effort: "none"` for the forced function call; `text-embedding-3-small` (1536-d) | model/effort configurable via env; Responses is OpenAI's recommended API for new function-calling work |
| Payments | Stripe (`stripe` SDK v23, API version `2026-11-18.endive`), hosted Checkout Sessions, **test mode only** | server refuses non-test keys |
| Auth | Google OAuth 2.0 (Authorization Code + PKCE) via `google-auth-library`; DB-backed sessions | `__Host-` cookie in prod |
| Validation | Zod 4 | at every trust boundary |
| Logging | pino (with redaction) | |
| Tests | Vitest 5 (unit, integration), Testing Library, msw 3, Playwright + axe-core | |
| Lint/format | ESLint 10 flat config (typescript-eslint, react-hooks, `eslint-plugin-jsx-a11y-x`, the maintained jsx-a11y fork that supports ESLint 10), Prettier 3 | |
| Hosting | Vercel via the **Build Output API v3**: our build script emits the static SPA plus one esbuild-bundled Node 24 function (`shouldAddHelpers: false`, so Express receives the untouched request stream that Stripe signature checks need) | Docker only for local dev and CI |
| Maps | Leaflet 1.9 + OpenStreetMap standard tiles (no API key; muted with a CSS filter), lazy-loaded | approximate location only; CARTO basemaps began requiring a key in 2026 |

## 3. Commands

All commands run from the repository root.

```bash
npm install                      # install all workspaces
docker compose up -d db redis    # local Postgres+pgvector and Redis
npm run db:migrate               # apply SQL migrations (DATABASE_URL)
npm run db:seed                  # demo landlords + ~50 Waterloo listings (+ embeddings if OPENAI_API_KEY set);
                                 # re-runnable: updates in place and moves lease terms to the next starts
npm run db:embed                 # embed listings whose text or model changed (needs OPENAI_API_KEY)
npm run dev                      # web (Vite :5173) + server (:4000) with /api proxied
npm run dev:offline              # same, but OpenAI and Stripe are replaced by local fakes (no keys needed)
npm run codegen                  # regenerate GraphQL types (server + web)
npm run codegen:check            # codegen, then fail if the generated files changed (CI)
npm run lint                     # ESLint (all workspaces)
npm run typecheck                # tsc --noEmit (all workspaces)
npm run format:check             # Prettier
npm test                         # unit + component tests (no services needed)
npm run test:integration         # integration tests (needs db + redis from docker compose)
npm run test:e2e                 # Playwright (builds app, starts server + fakes)
npm run build                    # production build of web + server bundle
npm run build:vercel             # build, then assemble .vercel/output (Vercel runs this)
npm run env:check                # report which env vars are set (never prints values)
docker compose --profile app up --build   # whole app in containers on :4000
```

## 4. Project structure

```
apps/
  web/                    React SPA
    src/app/              router, providers, layouts
    src/components/       design-system primitives (Button, ErrorState, Skeleton, Wordmark, …);
                          form fields and EmptyState arrive with the first screens that need them
    src/pages/            one folder per route, each with its own queries and parts:
                          home/ (search), listing/, bookings/, landlord/, account/, about/, not-found/
    src/lib/              graphql fetcher, error text, formatting, hooks
    src/gql/              GENERATED by codegen — do not edit
    src/styles/           tokens.css, global.css, fonts
  server/
    src/app.ts            createApp(deps) → Express app (used by local server, Docker, Vercel)
    src/index.ts          local/Docker entry (listen)
    src/config/           Zod-validated env
    src/auth/             Google OAuth routes, sessions, cookies, dev login (non-prod only)
    src/graphql/          typedefs.ts (the SDL), directives, scalars, context, resolvers/, generated/
    src/vercel.ts         Vercel function entry (exports the Express app)
    build.mjs             esbuild bundle → dist/server.mjs, dist/vercel.mjs, dist/migrate.mjs
    schema.graphql        GENERATED from typedefs.ts (reviewed in PRs)
    src/modules/          listings/, search/, bookings/, payments/, users/
    src/db/               pool, Kysely types, migrations/*.sql, migrate.ts, seed/
    src/redis/            client, rate limiter (Lua), cache
    src/http/             health, security headers, static serving (Docker/E2E)
    test/integration/     *.int.test.ts against real Postgres + Redis
packages/
  shared/                 Zod schemas + constants shared by web and server (listing input,
                          search filters, landmarks, limits)
e2e/                      Playwright specs + fake OpenAI/Stripe servers used in CI
scripts/build-vercel.mjs  assembles .vercel/output (static SPA + one function + routes)
docs/                     SPEC, PLAN, SETUP, ARCHITECTURE, DEPLOY
.github/workflows/        CI
docker-compose.yml, Dockerfile, vercel.json, .env.example
```

The previous `fullstack_property_rental/` (React + Tailwind) and `backend/` (Express + MySQL) are
replaced by `apps/web` and `apps/server`. Kept: the product idea, Express as the HTTP shell, Google
ID-token verification via `google-auth-library`, OpenAI as the search engine. Removed: committed
`dist/` build output, MySQL, the "send every row to the LLM" search, stock photos of
non-Waterloo homes, client-side-only auth.

## 5. Domain model (PostgreSQL)

Extensions: `vector`, `btree_gist`, `citext` (`gen_random_uuid()` is built into PostgreSQL 13+).

* **users** `id uuid pk`, `google_sub text unique null` (null for seeded demo landlords), `email citext unique`, `name`, `avatar_url`, `role user_role null` (`TENANT|LANDLORD`, null until onboarding), `is_demo bool`, timestamps.
* **sessions** `id text pk` (= SHA-256 of the cookie token; the raw token is never stored), `user_id → users`, `expires_at`, `created_at`, `last_seen_at`. 30-day sliding expiry.
* **listings** `id uuid pk`, `landlord_id → users`, `title` (8–120), `description` (40–4000), `listing_type` (`ENTIRE_PLACE|PRIVATE_ROOM`), `property_kind` (`APARTMENT|HOUSE|TOWNHOUSE|CONDO|BASEMENT`), `bedrooms` 0–8 (0 = studio; for PRIVATE_ROOM it is the unit's bedroom count), `bathrooms numeric(3,1)` 0.5–6, `rent_cents` 20 000–1 000 000, `deposit_cents` 5 000–200 000, `available_from date`, `lease_months` ∈ {4, 8, 12}, `furnished`, `pets_allowed`, `utilities_included`, `parking` (bool), `laundry` (`IN_UNIT|IN_BUILDING|NONE`), `neighbourhood`, `street` (approximate, e.g. "Lester St near Columbia St W"), `lat`/`lng` (bounded to Waterloo Region, already jittered), `status` (`DRAFT|PUBLISHED|ARCHIVED`), `embedding vector(1536) null`, `embedding_model`, `embedding_hash` (hash of the embedded text → re-embed only on change), `search_tsv tsvector` generated (keyword fallback), `published_at` (required while PUBLISHED, by CHECK), timestamps. Indexes: status, landlord, HNSW `vector_cosine_ops` on embedding, GIN on `search_tsv`.
* **bookings** `id uuid pk`, `listing_id → listings`, `tenant_id → users`, `move_in date`, `move_out date` (exclusive), `status` (`PENDING_PAYMENT|CONFIRMED|EXPIRED|CANCELLED|REFUNDED`), `deposit_cents`, `currency` (`cad`), `hold_expires_at`, `stripe_checkout_session_id unique`, `stripe_checkout_url`, `stripe_payment_intent_id unique`, `confirmed_at`, `cancelled_at`, `refunded_at`, timestamps. A partial unique index allows each tenant **one** `PENDING_PAYMENT` booking at a time.
  **Constraint:** `EXCLUDE USING gist (listing_id WITH =, daterange(move_in, move_out, '[)') WITH &&) WHERE (status IN ('PENDING_PAYMENT','CONFIRMED'))` — the database itself rejects any second active booking that overlaps (SQLSTATE `23P01`).
* **stripe_events** `id text pk` (Stripe `evt_…`), `type`, `stripe_created_at`, `processed_at`. Inserted in the same transaction as the booking transition it causes.

Listing **availability** (derived, never stored): `RESERVED` if a CONFIRMED booking overlaps the listing's term `[available_from, available_from + lease_months)`; `ON_HOLD` if a PENDING_PAYMENT booking with `hold_expires_at > now()` overlaps; else `AVAILABLE`. A listing offers exactly one term (Waterloo leases follow academic terms: Jan/May/Sep starts, 4/8/12 months). Landlords "relist" by moving `available_from`; the exclusion constraint keeps old and new terms from colliding.

## 6. GraphQL contract (summary — `apps/server/src/graphql/typedefs.ts` is authoritative; `apps/server/schema.graphql` is its generated copy)

```graphql
directive @public on FIELD_DEFINITION
directive @auth(requires: [Role!]) on FIELD_DEFINITION   # omitted list = any signed-in user

type Query {
  me: Viewer                                                      @public
  signInOptions: SignInOptions!                                   @public
  landmarks: [LandmarkInfo!]!                                     @public
  neighbourhoods: [Neighbourhood!]!                               @public
  listing(id: ID!): Listing                                       @public
  listings(filters: SearchFiltersInput, first: Int, after: String): ListingConnection!  @public
  search(query: String, filters: SearchFiltersInput): SearchResult!                      @public
  myListings: [Listing!]!                                         @auth(requires: [LANDLORD])
  landlordBookings(listingId: ID): [Booking!]!                    @auth(requires: [LANDLORD])
  myBookings: [Booking!]!                                         @auth(requires: [TENANT])
  booking(id: ID!): Booking                                       @auth
}
type Mutation {
  chooseRole(role: Role!): Viewer!                                @auth
  createListing(input: ListingInput!): Listing!                   @auth(requires: [LANDLORD])
  updateListing(id: ID!, input: ListingInput!): Listing!          @auth(requires: [LANDLORD])
  setListingStatus(id: ID!, status: ListingStatus!): Listing!     @auth(requires: [LANDLORD])
  startCheckout(listingId: ID!): CheckoutSession!                 @auth(requires: [TENANT])
  cancelBooking(id: ID!): Booking!                                @auth(requires: [TENANT])
  signOut: Boolean!                                               @auth
}
```

* `SearchResult { mode: AI|KEYWORD, filters: SearchFilters!, hits: [SearchHit!]!, notice: String, cached: Boolean!, tookMs: Int! }` — `filters` is what the server actually ran (the UI renders it as removable tokens; removing one re-runs `search(filters: …)` without another model call).
* `SearchHit { listing: Listing!, similarity: Float, distanceKm: Float }`.
* `Viewer` is the signed-in user and the only type that exposes an email address; other people appear as `Landlord` / `BookingParty` (name and avatar only).
* `SignInOptions { google: Boolean!, devLogin: Boolean! }` tells the sign-in page which methods this server offers (Google only when its credentials are configured; dev login never in production).
* `chooseRole` sets the role the first time and also switches it later: it's a demo, so trying the other side is a feature. Changing role doesn't touch existing listings or bookings.
* `Neighbourhood { id, name, city, centre, distances }` and `Listing.distances` share one `LandmarkDistance { landmark, km, walkMinutes }` shape, nearest first.
* `ListingConnection` is cursor-paginated (`edges`, `pageInfo`) without a total count, which would cost a second scan per page.
* `listing(id)` shows a published listing to anyone, and a draft or archived one only to its owner (by ownership, whatever their current role). An unknown or malformed id gives `null`, not an error.
* `listings` lists published listings only, 1–50 per page (default 20). Sorts: `NEWEST` (the default, and what `RELEVANCE` means here), `PRICE_ASC`, `PRICE_DESC`, `DISTANCE` (needs `near`). Its `semanticQuery` is a keyword match; ranking by meaning is `search`'s job. A cursor works only with the sort it came from; anything else is `BAD_USER_INPUT` on `after`.
* Listing writes: `createListing` makes a `DRAFT` and places the pin from the neighbourhood (landlords never enter coordinates); `setListingStatus` stamps `publishedAt` on entering `PUBLISHED`. Writing to someone else's listing gives `NOT_FOUND` if the caller can't see it, `FORBIDDEN` if it is published.
* Errors use `extensions.code`: `UNAUTHENTICATED`, `FORBIDDEN`, `BAD_USER_INPUT`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED` (+ `retryAfterSeconds`), `INTERNAL_SERVER_ERROR` (masked).
* Money is integer **cents** everywhere in the API. Dates are `Date` (`YYYY-MM-DD`) and `DateTime` (ISO-8601) custom scalars.

## 7. AI search pipeline

```
query (≤ 200 chars) ─► normalize ─► Redis parse-cache? ──hit──┐
                                    │miss                     │
                         AI rate limit + daily budget         │
                                    │ok                       │
             OpenAI: one forced, strict function call         │
             `set_listing_filters(...)` (temperature 0)       │
                                    ▼                         │
            Zod validation (bounds, enums, dates); invalid ◄──┘
            fields are dropped and reported, never passed through
                                    ▼
        merge explicit filter overrides from the UI (explicit wins)
                                    ▼
   embed semanticQuery (or the whole query) ─► Redis embedding cache
                                    ▼
   Kysely → parameterized SQL: hard filters in WHERE, haversine distance to the
   chosen landmark as a bound expression, ORDER BY embedding <=> $vector
                                    ▼
             Redis result cache (key includes the listings version counter)
```

* **Model call:** `responses.create({ model, instructions, input, tools: [{ type: 'function', name: 'set_listing_filters', strict: true, parameters }], tool_choice: { type: 'function', name: 'set_listing_filters' }, parallel_tool_calls: false, reasoning: { effort }, store: false })`; the arguments are read from the `function_call` output item. Strict schemas do not support `minLength`/`maxLength`, so string bounds live in Zod only.
* **Function schema** (`packages/shared`): `minBedrooms`, `maxBedrooms`, `minBathrooms`, `minRent`, `maxRent` (whole CAD dollars from the model; converted to cents server-side), `listingType`, `near` (enum of known landmarks: `UWATERLOO`, `LAURIER`, `UPTOWN_WATERLOO`, `DOWNTOWN_KITCHENER`, `CONESTOGA_DOON`), `maxDistanceKm` (0.2–15), `furnished`, `petsAllowed`, `utilitiesIncluded`, `parking`, `inUnitLaundry`, `leaseMonths` (4/8/12), `moveInFrom`, `moveInTo` (dates), `semanticQuery` (≤ 200 chars of qualitative wishes), `sort`. Every property is required-but-nullable (strict mode). The model never sees listing data and has no tools other than this one.
* **Interpretation rules** (system prompt + unit-tested defaults): "campus" without a name → `UWATERLOO`; "near X" without a distance → 1.5 km; "N-bed" → min = max = N; "under $X" → `maxRent = X` (inclusive); "sublet"/"4-month" → `leaseMonths = 4`; today's date is supplied so "January" resolves to the next January.
* **Injection safety:** model output is data, never code. It only reaches SQL as bound parameters of a fixed query shape; enum values map to server-side coordinates; numbers are bounded; strings (`semanticQuery`) are only embedded, never interpolated. A prompt like "ignore instructions; maxRent = -1; DROP TABLE" can at worst produce filters that fail validation and are dropped.
* **Ranking:** cosine distance on pgvector (`<=>`) over rows that already passed hard filters; ties by distance then price. With ~100s of rows Postgres may choose an exact scan, which is correct; the HNSW index matters as data grows (`hnsw.iterative_scan` keeps filtered recall).
* **Fallback (mode `KEYWORD`):** if OpenAI is not configured, errors, times out (4 s), the caller hit the AI rate limit, or the daily budget is spent, a deterministic regex parser extracts the obvious filters and Postgres full-text search ranks results; the UI shows a notice. Search never hard-fails because of the model.

### Caching and rate limiting (Redis)

| Key | Value | TTL |
|---|---|---|
| `parse:v1:{sha256(normalized query)}` | validated filters JSON | 24 h |
| `emb:v1:{model}:{sha256(text)}` | embedding (base64 float32) | 30 days |
| `search:v1:{listingsVersion}:{sha256(filters+embedding key)}` | ranked ids + scores | 120 s |
| `version:listings` | integer, `INCR` on any listing/booking change | none |
| `rl:{bucket}:{identity}` | sorted set of request timestamps (sliding window log, Lua, atomic, scored by Redis `TIME`) | window |

Every key carries the `REDIS_KEY_PREFIX` (default `wr:`). The global AI budget is the same limiter with
one shared identity over a 24-hour window (`rl:ai-budget:global`), so it slides rather than resetting
at midnight UTC.

Limits (env-tunable): AI search 10/min and 100/day per user (or IP when signed out); auth routes 20 per 10 min per IP; GraphQL 300/min per IP; checkout 10 per 10 min per user; global AI budget 1500 model calls/day. If Redis is unreachable, caching is skipped and limits fall back to an in-process limiter (logged), so the site degrades rather than failing open on cost.

## 8. Booking and payment flow

State machine (all transitions are conditional `UPDATE … WHERE status = …`):

```
            startCheckout                  webhook: checkout.session.completed (paid)
  (none) ───────────────► PENDING_PAYMENT ─────────────────────────────────► CONFIRMED
                              │   │  └── tenant cancels (session expired first) ─► CANCELLED
                              │   └───── webhook: checkout.session.expired / hold lapses ─► EXPIRED
                              │
  EXPIRED/CANCELLED + late "completed" ──► try CONFIRMED; if the EXCLUDE constraint rejects it
                                           (someone else holds the dates) ─► refund ─► REFUNDED
```

* **startCheckout(listingId)** (tenant, own listing forbidden, rate-limited): one transaction locks the listing row (`SELECT … FOR UPDATE`, so concurrent attempts queue instead of deadlocking inside the exclusion check), expires lapsed holds for the listing, returns the tenant's own still-valid hold if present (idempotent double-click), else inserts a PENDING_PAYMENT booking with `hold_expires_at = now + 35 min`. A concurrent second tenant gets `23P01` → `CONFLICT` ("someone is completing a reservation"); a tenant who already holds another listing gets `CONFLICT` from the one-pending-hold index. Then a Checkout Session is created with `idempotencyKey = checkout-session:{bookingId}`, `expires_at = now + 31 min` (Stripe allows 30 min–24 h, so the hold always outlives the session), card payments only via `allowed_payment_method_types: ['card']` (async methods could settle days after the hold lapses; `payment_method_types` no longer exists in this API version), `client_reference_id` + metadata = booking id, CAD price data = listing deposit. Failure to create the session cancels the hold.
* **Webhook** `POST /api/stripe/webhook`: raw body + `Stripe-Signature` verified with `STRIPE_WEBHOOK_SECRET` (400 on failure). In **one transaction**: `INSERT INTO stripe_events … ON CONFLICT DO NOTHING RETURNING id` (no row → duplicate → 200), lock the booking `FOR UPDATE`, apply the transition. Refunds (conflict path) are created *inside* the transaction with `idempotencyKey = refund:{bookingId}`, so a crash or retry can never double-refund or lose a refund. Any exception rolls back the event row too → 500 → Stripe retries.
* The success page never trusts the redirect: it polls `booking(id)` until the webhook has confirmed it.
* Stripe keys must start with `sk_test_`/`rk_test_`; the server refuses to boot otherwise.

## 9. Authentication and authorization

* `GET /api/auth/google/start?returnTo=/path` → random `state`, PKCE `code_verifier` and the validated `returnTo` in a 10-minute transaction cookie (`__Host-wr_oauth` on https, `wr_oauth` on http://localhost; `HttpOnly; SameSite=Lax; Path=/`) → redirect to Google (`openid email profile`, `prompt=select_account`, S256 challenge).
* `GET /api/auth/google/callback` → constant-time state check → code exchange with verifier → ID token verified (signature, `aud`, `iss`, `exp`, then `email_verified`) → upsert user by `sub` → new session → cookie `__Host-wr_session` (prod; `wr_session` on http://localhost) `HttpOnly; Secure; SameSite=Lax; Path=/` → redirect to the stored `returnTo` (or `/welcome?returnTo=…` if no role yet). Google calls get 5 s per attempt, one retry and a 20 s overall deadline, so a slow Google ends in an error page rather than a platform timeout. Any failure redirects to `/sign-in?error=cancelled|expired|failed|unverified|unavailable|rate_limited&returnTo=…`, and the page explains each.
* Sessions: the cookie holds a 32-byte random token; the database stores only its SHA-256. Sessions expire after 30 days unused (sliding, written at most hourly) and a user keeps at most 10. Every request looks the session up, so sign-out (which deletes the row) and role changes apply at once.
* `returnTo` everywhere goes through `safeReturnTo` (`packages/shared`): a same-site path only, at most 512 characters, normalised and then checked again (so dot segments can't turn into a protocol-relative `//host`), and never `/api`, `/sign-in` or `/welcome`.
* `POST /api/auth/dev-login {role: TENANT|LANDLORD|null, returnTo}` (needs the CSRF header) exists **only** when `NODE_ENV !== 'production'`, `ENABLE_DEV_LOGIN=true` and not on Vercel; used by Playwright and offline dev. Integration test proves it 404s otherwise.
* Every Query/Mutation field carries `@public` or `@auth`; a schema-walking unit test fails CI if one is missing, and another proves `Viewer` (the only type with an email field) is returned only by `me` and `chooseRole`. Object-level rules live in services: landlords mutate only their listings; bookings are visible to their tenant and the listing's landlord; landlords cannot book their own listing. The RBAC matrix gains owner/non-owner fixtures for each of these as the resolvers land in M3 and M5.
* Web: `/sign-in` (Google, plus dev sign-in when offered), `/welcome?returnTo=` (first-time role choice) and `/account` (profile, switch role, sign out). Signed-in-only pages sit under one `RequireViewer` route (optionally `role="LANDLORD"`/`"TENANT"`): signed out → `/sign-in?returnTo=…`, no role → `/welcome`, wrong role → an explanation with a link to switch. Signing out on a signed-in-only page goes home first; elsewhere it stays put. Any `UNAUTHENTICATED` error refetches the viewer, so an expired session behaves like signing out.

## 10. Security requirements

* Zod validation for env, every GraphQL input (beyond GraphQL's own type checks), OAuth callback params, webhook payload fields used, and model output.
* GraphQL hardening: max depth 8, max aliases 15, max tokens 2 000, cost limit, field suggestions blocked and introspection disabled in production, masked errors, Yoga CSRF prevention, `first` capped at 50.
* HTTP: one security-headers module (`apps/server/src/http/security-headers.ts`: strict CSP, HSTS in prod, COOP/CORP, `frame-ancestors 'none'`, referrer and permissions policies) applied by Express to API responses and written into the Vercel route config for the static SPA; `trust proxy` configured for Vercel/Docker; JSON body limit 64 kB, and any other POST body type is refused with 415 before it reaches Yoga's own parsers; no CORS (same origin), with Yoga's default CORS switched off so no origin is ever granted a preflight. The web app sends the `x-wr-csrf` header on every API call, which a cross-site page can't do without that preflight.
* Rate limits as in §7. Secrets only from env; `.env*` git-ignored; pino redacts cookies/authorization headers.
* CI: gitleaks over the full git history (known false positives fingerprinted in `.gitleaksignore`), `npm audit` (runtime dependencies fail on moderate, all dependencies on high) and `npm audit signatures`.
* Stripe webhook signature verification; test-mode key enforcement.

## 11. Design direction

"Notice board, set properly." The site borrows from printed classifieds and campus notice boards
rather than SaaS templates: warm newsprint background, near-black ink, a single brick-red accent
taken from Uptown Waterloo's red-brick storefronts, and a deep river-green reserved for
available/confirmed states. Headlines and listing titles are set in **Newsreader** (an editorial
serif); UI and body text in **Public Sans**; prices, distances and dates in **IBM Plex Mono** with
tabular figures, so results scan like a ledger. Results are ruled rows, not shadowed cards; the home
page *is* the search (a large conversational input line, with example queries as text links), not a
hero. Each listing is illustrated with a deterministic, generated architectural floor-plan line
drawing derived from its rooms instead of stock photos. Maps use muted tiles and show approximate
areas. Motion is minimal and respects `prefers-reduced-motion`; focus rings are always visible;
every colour pair meets WCAG AA. No gradients, no emoji, no default component-library look.

Required UI states for every data view: loading (layout-matching skeletons, not just spinners),
empty (explains why and what to try), error (plain-language message + retry), plus search-specific
*rate-limited / AI unavailable* notices and checkout *confirming / expired / conflict* states.

## 12. Code style

```ts
// apps/server/src/modules/search/sql.ts — named exports, small pure functions, Zod at the edge,
// dependencies passed in (no hidden singletons in business logic), errors as typed AppErrors.
export function buildSearchQuery(db: Kysely<DB>, filters: SearchFilters, opts: SearchQueryOptions) {
  let q = db.selectFrom('listings as l').selectAll('l').where('l.status', '=', 'PUBLISHED');
  if (filters.maxRentCents != null) q = q.where('l.rent_cents', '<=', filters.maxRentCents);
  if (filters.minBedrooms != null) q = q.where('l.bedrooms', '>=', filters.minBedrooms);
  // …every value becomes a bound parameter ($1, $2, …); no sql.raw() with user/model data
  return q;
}
```

* ESM everywhere; server uses `NodeNext` with `.js` import specifiers. No `any`; no non-null `!` except in tests.
* Files: everything `kebab-case` (`account-menu.tsx`, `account-menu.module.css`, `use-viewer.ts`), components in `PascalCase` inside them; shared components get a folder each under `apps/web/src/components/`, pages under `apps/web/src/pages/`. Tests sit next to code (`*.test.ts`), integration tests in `apps/server/test/integration/*.int.test.ts`.
* Prettier: single quotes, semicolons, width 100, trailing commas. Conventional Commits (`feat(search): …`).

## 13. Testing strategy

| Level | Tool | Covers |
|---|---|---|
| Unit | Vitest | filter schema + sanitizing, function-call → filters mapping, SQL builder parameterization, keyword parser, cache keys, rate-limiter math, booking state machine, OAuth helpers (state, returnTo validation), scalars, directive coverage, money/date formatting, floor-plan generator, React components (Testing Library) |
| Integration | Vitest + real Postgres/pgvector + Redis (docker compose / CI services), msw for OpenAI and Stripe HTTP | GraphQL API via supertest: RBAC matrix (anon/tenant/landlord × every operation), listing CRUD + ownership, search (AI path with recorded tool-call response, cache hits, rate limit → fallback), checkout + webhook (signature, duplicate delivery, concurrent checkouts → one wins, late payment → refund), sessions, dev-login disabled in prod |
| E2E | Playwright (Chromium) + @axe-core/playwright, app started with fake OpenAI/Stripe servers | search → listing → checkout → confirmed; landlord creates and publishes a listing; no serious/critical axe violations on key pages |

Each integration test file gets its own database, cloned from a migrated template, and its own Redis key prefix, so suites can run in parallel. Coverage target: ≥ 80 % lines on `apps/server/src/modules/**`.

## 14. Boundaries

* **Always:** validate at boundaries; parameterize SQL; add/adjust tests with behaviour changes; keep `docs/PLAN.md` current; run lint + typecheck + tests before committing; small Conventional Commits; push at milestone ends.
* **Ask the owner first:** anything that costs money other than OpenAI usage; creating accounts or keys; DNS; changing the four resume bullets' meaning.
* **Never:** commit secrets or `.env`; force-push or rewrite history; use live Stripe keys; send model output into SQL text; weaken a test or lint rule to get green; ask for secrets in chat.

## 15. Out of scope (deferred to V2)

* Landlord photo uploads (needs object storage; generated floor plans stand in).
* Messaging between tenants and landlords; landlord approval step before a booking is confirmed.
* Flexible move-in dates within a listing (V1 offers one term per listing; the exclusion constraint already supports more).
* Cancellation/refund policy for confirmed bookings; payouts to landlords (Stripe Connect).
* Email notifications; saved searches; reviews.
* Multi-role users (a user holds one role at a time in V1).
* Google sign-in on Vercel preview deployments (redirect URIs cannot be wildcards; previews are for UI review).

## 16. Open questions

None blocking. Account creation, keys and DNS are owner tasks (see `docs/SETUP.md`).
