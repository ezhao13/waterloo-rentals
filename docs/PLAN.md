# Implementation Plan: Waterloo Rentals V1

Source spec: [`docs/SPEC.md`](SPEC.md). Owner-facing setup: [`docs/SETUP.md`](SETUP.md).

## Status (keep this block current — it is the hand-off for the next session)

| | |
|---|---|
| **Current milestone** | M7 done and live, every launch check passed: https://waterloo-rentals.vercel.app serves the API with Neon, Upstash, published Google sign-in and Stripe test checkout. The old `e-commerce-project-nine-pink.vercel.app` hostname redirects to it. |
| **Last updated** | 2026-12-16 |
| **Done so far** | M0 (spec, plan, setup docs). M1 foundation: monorepo, env config, schema + double-booking constraint, Redis limiter/cache, GraphQL API with RBAC directives, web shell with Home and About, esbuild + Vercel output, CI. M2 auth: database sessions, Google OAuth (PKCE), guarded dev login, role choice/switch, RBAC matrix, web sign-in/welcome/account pages, route guard and header account menu. M3 complete: listings API, sample data, public listing pages, landlord dashboard and editor. M4 AI search. M5 bookings: holds, Stripe Checkout, signed webhooks with refund reconciliation, reserve panel and bookings pages. M6: offline fakes, Playwright with axe, security pass, Lighthouse, Docker image and CI smoke test. M7: ARCHITECTURE, DEPLOY, SETUP and README. Launch checks, ending with a paid test booking on the live site (2026-12-16) |
| **Next step** | Nothing required. Optional, the owner's call: an OpenAI key for natural-language search, and a custom domain that the owner claims and names. OpenAI search and Google secret rotation are not planned (owner decision, 2026-12-12). is-a.dev was dropped (2026-12-13); its unverified `waterloo-rentals.is-a.dev` entry can be removed from the Vercel project |
| **Blocked on owner** | Nothing |

Conventions for updating: tick tasks as they land (`[x]`), add the commit short-SHA after the task,
and append one line to the hand-off log at the bottom at the end of every session or milestone.

## Overview

Rebuild the repo into an npm-workspaces monorepo (`apps/web`, `apps/server`, `packages/shared`,
`e2e`) delivering the four requirements R1–R4 in SPEC §1. The work is ordered so that the
riskiest and most foundational pieces (data model, GraphQL contract, auth directive, test harness)
land first. After that the feature slices (listings, search, bookings) are independent and can be
built in parallel against the frozen contract.

## Architecture decisions (details in SPEC; rationale in ARCHITECTURE.md at the end)

- **Contract first.** `schema.graphql` + SQL migration 0001 + `packages/shared` Zod schemas are written in M1 and frozen during parallel feature work. Codegen gives typed resolvers and typed client documents from the one SDL.
- **One Express app, three hosts.** `createApp()` runs under the local dev server, the Docker image, and the single Vercel function, so behaviour is identical everywhere.
- **Database enforces invariants.** `EXCLUDE USING gist` for double-booking and CHECK constraints for listing bounds; application code handles the error codes rather than racing.
- **Model output is data.** The AI step only produces a Zod-validated filter object; SQL shape is fixed and parameterized.
- **Fakes at the HTTP boundary for tests.** msw for OpenAI/Stripe/Google in integration tests; small fake OpenAI/Stripe servers for E2E and `dev:offline`. Production code paths are the real SDK calls.

## Task list

### M0 — Spec, plan, setup docs
- [x] T0.1 `docs/SPEC.md`
- [x] T0.2 `docs/PLAN.md`
- [x] T0.3 Verify vendor facts against current docs and installed SDK typings (Vercel, OpenAI, Stripe, Neon, Upstash, Google OAuth, is-a.dev)
- [x] T0.4 `docs/SETUP.md` (every account/key, step by step) + root `.env.example`
- [x] T0.5 Commit and push
- **Checkpoint M0:** owner can start creating accounts while M1 proceeds.

### M1 — Foundation (sequential; sets the conventions everything else copies)
- [x] T1.1 `efcfdc4` Repo restructure: `git rm` committed `dist/` and old apps, root workspaces `package.json`, `.gitignore`, `.editorconfig`, Prettier, base `tsconfig`, ESLint flat config.
  *Accept:* `npm install`, `npm run lint`, `npm run typecheck` pass. *Verify:* run them.
- [x] T1.2 `e3621cf` `docker-compose.yml` (pgvector + Redis), Zod env config, pino logger, `env:check`.
  *Accept:* `docker compose up -d db redis` healthy; server refuses to boot on invalid env / live Stripe key (unit test).
- [x] T1.3 `a8d1b7d` DB: pool, Kysely types, migration 0001 (all tables, constraints, indexes), migrate script, per-test-file database harness.
  *Accept:* migration applies on a clean DB; integration test proves the exclusion constraint rejects overlapping active bookings.
- [x] T1.4 `35b3627` `ea33e21` Server skeleton: `createApp`, security headers/CSP (one module, no helmet), trust proxy, health, error handler, Yoga at `/api/graphql` with the full SDL, scalars, `@auth`/`@public` directive transformer + coverage test, GraphQL hardening plugins, CSRF prevention, codegen (server + web).
  *Accept:* `GET /api/health` 200; `{ me }` → null; directive-coverage test fails if a root field lacks a policy.
- [x] T1.5 `c70929a` Redis: client, Lua sliding-window limiter with in-memory fallback, JSON cache helpers.
  *Accept:* unit + integration tests for window math, atomicity under concurrency, fallback when Redis is down.
- [x] T1.6 `21a674b` `packages/shared`: landmarks, limits, listing-input schema, search-filter schema + strict JSON schema for the model.
  *Accept:* unit test proves the JSON schema and Zod schema agree on fields, enums and bounds.
- [x] T1.7 `f2449c7` `e1cad6d` `529f2fe` Web skeleton: Vite/React/Router/Query, typed GraphQL fetcher, tokens + fonts, layout (demo banner, header, footer), primitives (Button, Skeleton, ErrorState), Home (neighbourhood distances from the API) and About pages, 404 + route error. Field/Select/Checkbox/EmptyState move to the first screens that use them (T2.4, T3.4, T4.5).
  *Accept:* shell renders; DevTools screenshots at 320, 375 and 1280 px reviewed and fixed.
- [x] T1.8 `81c968b` `b223a04` `b73f047` `fd47548` CI: lint, typecheck, format, codegen drift check, unit, integration (service containers), build + Vercel output, `npm audit` + signatures, gitleaks (full history). Also `scripts/build-vercel.mjs` + `vercel.json`.
  *Accept:* green run on GitHub.
- **Checkpoint M1:** all checks green locally and in CI → push.

Notes carried forward from M1:
- startCheckout must `SELECT … FOR UPDATE` the listing row before inserting (unserialized inserts into the exclusion constraint can deadlock; proven in `booking-constraints.int.test.ts`).
- Docker image (T6.5) needs Express to serve `apps/web/dist` with the same security headers and the SPA fallback that `scripts/build-vercel.mjs` writes for Vercel.
- Web bundle is ~460 kB (142 kB gzip) on one route; add route-level `lazy()` for the listing (Leaflet) and landlord pages in M3 and re-check in T6.4. The server bundle is ~5.5 MB unminified; try `minify` + `keepNames` if cold starts look slow.
- Vitest must run from an upper-case drive path on Windows (`C:\…`); a lower-case `c:` cwd loads modules twice.

### M2 — Auth and RBAC (vertical slice)
- [x] T2.1 `0f81093` Sessions: create/lookup/slide/revoke, hashed tokens, cookie helpers, user in GraphQL context.
- [x] T2.2 `f294810` `04923ac` Google OAuth start/callback (state, PKCE, ID-token verification, safe `returnTo`), auth rate limit; tests with msw-mocked Google endpoints.
- [x] T2.3 `0f81093` `04923ac` Guarded dev login, `signOut`, `chooseRole`, `me`; RBAC matrix integration test.
- [x] T2.4 `f2347d8` `b552247` `2dde001` `0f5b0e8` Web: sign-in, welcome (role choice), account page, header account menu, role-guarded routes. Visual check at 320/375/768/1280 px.
- [x] Security review of the auth work: `cd2a93f` (no CORS, JSON-only bodies), plus fixes folded into `f294810` (returnTo normalisation) and `04923ac` (Google deadline). `00070e7` drops the unused helmet.
- **Checkpoint M2:** sign in (dev login locally), choose role, guarded pages behave; push.

Notes carried forward from M2:
- The RBAC matrix uses random ids, so it can't see object-level bugs. As each resolver lands (T3.1, T5.3), add fixtures owned by another landlord or tenant and subjects for "other landlord", "other tenant" and "landlord who switched to tenant" for every field that takes an id. Expect NOT_FOUND/FORBIDDEN with null data, and make the matrix's "allowed" rows require no errors once the field has a resolver.
- Signed-in-only pages go under the `RequireViewer` layout route in `app/routes.tsx`; pass `requires="LANDLORD"` or `requires="TENANT"` (renamed from `role`, which jsx-a11y reads as an ARIA role) (it already explains the wrong-role case). Add "Your listings" (M3) and "Your bookings" (M5) to the account menu next to "Your account".
- The header's account menu panel is `z-index: 30`. Give the Leaflet map container `isolation: isolate` (T3.3), or Leaflet's panes (z-index 400+) will draw over the open menu.
- Live regions that start empty must not leave a gap: grid gaps apply to empty items, so use a margin-based stack (see `account-page.module.css`).
- The Chrome DevTools MCP server broke mid-session (a module-export error inside the package). Visual QA then used Playwright scripts against the dev server; if it is still broken in T6.4, do the same.

### M3 — Listings and sample data
- [x] T3.1 `50f1d6a` `83cbd07` `2c1050c` `258e2ee` Listings repository/service/resolvers: `listing`, `listings` (cursor pagination), `myListings`, create/update/setStatus with ownership; availability derivation; landmark distances; integration tests.
- [x] T3.2 `37c78d0` `2bd05aa` Seed: fictional sample landlords + ~50 realistic Waterloo listings (terms computed from today), embeddings when `OPENAI_API_KEY` is set; `npm run db:seed`; backfill script for embeddings.
- [x] T3.3 `e3ea102` `511fc8f` Web: floor-plan generator, listing rows, listing page (facts, plan, lazy map, term, deposit, availability). DevTools check.
- [x] T3.4 `a69c0c2` Web: landlord dashboard + listing editor (shared Zod validation, server error mapping). DevTools check.
- **Checkpoint M3:** browse and manage listings end to end; push.

Notes carried forward from M3:
- The listings module (`apps/server/src/modules/listings/`) is what M4 and M5 build on:
  - `hardFiltersSql` and `keywordMatchSql` (filters.ts) are the bound WHERE pieces T4.3 reuses.
  - `findListing` (repository.ts) returns the `ListingParent` that `Booking.listing` and `SearchHit.listing` must resolve to.
  - `LISTINGS_VERSION` (service.ts) is the cache-version name every listing write bumps. Bookings must bump it too, since availability changes.
- `listings` lists published listings only. RELEVANCE means newest first there, and `semanticQuery` is a plain keyword match. Ranking by meaning belongs to `search`.
- `updateListing` leaves the embedding alone. M4 must re-embed on write, or the backfill must use `embedding_hash` to spot stale rows; until then an edited listing ranks by its old text.
- The seed sets terms from the day it runs, so deployed sample listings go stale as those dates pass. Re-running `npm run db:seed` is safe and moves every term forward (T3.2); DEPLOY.md (T7.2) must tell the owner to re-run it each term.
- Local data: `npm run db:seed` against the dev database gives 53 published listings, 4 of them reserved. Use them for the T3.3/T3.4 visual checks.
- M5: `startCheckout` must require a PUBLISHED listing. A landlord can archive a listing while a tenant is paying; the webhook still confirms (the money is taken), and the landlord sees the booking.
- Ownership, not the current role, decides who sees a draft. A landlord who switched to tenant still sees their drafts via `listing(id)` but can't edit them (the RBAC object-level table pins this).

### M4 — AI search
- [x] T4.1 (shared package in M1) Filter sanitizing + keyword fallback parser (unit tests incl. injection-style inputs).
- [x] T4.2 `835b6f5` OpenAI function-calling parser (forced strict tool call, timeout) + embeddings client; msw contract tests.
- [x] T4.3 `835b6f5` Kysely search query: hard filters, bound haversine distance, pgvector ranking; unit test asserts parameterization; integration test asserts ranking.
- [x] T4.4 `835b6f5` Redis caching (parse, embedding, results with listings-version) + AI rate limits + daily budget + graceful fallback; integration tests.
- [x] T4.5 `ce8b655` Web: search line, example queries, interpreted filter tokens (remove/edit → re-query without the model), results, URL state, all states. DevTools check.
- **Checkpoint M4:** "2-bed under $1000 near campus" returns sensible ranked results locally (fake model) and via real OpenAI once a key exists; push.

### M5 — Bookings and Stripe
- [x] T5.1 `95ee7d8` `startCheckout`: hold transaction, idempotent reuse, conflict handling, Checkout Session with idempotency key; concurrency integration test (two tenants, one wins).
- [x] T5.2 `95ee7d8` Webhook: raw body, signature check, event de-dupe in the same transaction, guarded transitions, refund-on-conflict with idempotency key; tests for duplicate delivery, expiry, late payment.
- [x] T5.3 `95ee7d8` `cancelBooking`, `myBookings`, `landlordBookings`, `booking(id)` + authorization tests.
- [x] T5.4 `d9f94b8` `748aefa` `accf16a` Web: reserve panel, booking status page (polling until confirmed), my bookings, landlord bookings. DevTools check.
- **Checkpoint M5:** full reserve → pay (test card) → confirmed loop works locally with Stripe CLI when keys exist, and with the fake in CI; push.

### M6 — Hardening, E2E, delivery
- [x] T6.1 `95ee7d8` `f490bfd` Fake OpenAI + fake Stripe servers; `npm run dev:offline`.
- [x] T6.2 `f490bfd` Playwright: search → listing → checkout → confirmed; landlord creates + publishes; axe scans.
- [x] T6.3 `a439254` Security pass (headers/CSP, GraphQL limits, rate limits, cookies, validation audit, error masking, log redaction).
- [x] T6.4 `cb37534` Accessibility + visual QA of every page at 375/768/1280 px with DevTools; Lighthouse.
- [x] T6.5 `f490bfd` Production `Dockerfile` (multi-stage, non-root) + compose `app` profile + CI image build and smoke test + CI E2E job.
- **Checkpoint M6:** CI fully green with all jobs; push.

### M7 — Docs and deploy hand-off
- [x] T7.1 `3a9ba3b` `docs/ARCHITECTURE.md` (why GraphQL, injection safety, webhook idempotency, double-booking, caching/rate-limit strategy, trade-offs).
- [x] T7.2 `3a9ba3b` `docs/DEPLOY.md` (Vercel, Neon migrations/seed, Upstash, env vars, is-a.dev PR, Google redirect URIs, Stripe webhook endpoint, smoke checklist).
- [x] T7.3 `3a9ba3b` Root README; final PLAN update.
- **Checkpoint M7:** owner can deploy by following DEPLOY.md.

## Parallelization

- M0–M1 are sequential (one author sets conventions).
- After M1, the contract files are frozen: `schema.graphql`, `db/migrations/*`, `packages/shared`, root/package manifests. Backend slices (listings / search / bookings) and their web feature folders can be built by separate agents in separate worktrees with disjoint file ownership; anything needing a contract change is reported back rather than edited.
- Browser-based visual QA runs centrally (one Chrome instance) after each merge.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Real OpenAI/Stripe/Google can't be exercised until the owner creates keys | High | Contract tests built from documented response shapes; E2E on fakes; `npm run smoke:*` scripts for the owner to run once keys exist |
| Vercel body parsing breaks Stripe signature verification | High | Raw-body handling verified against Vercel docs; signature integration test; deploy checklist runs `stripe trigger` against production |
| New majors (TS 6, React Router 8, Vite 8, Vitest 5, msw 3, ioredis 6, openai 7, stripe 23) differ from older docs | Medium | Verify each API from installed typings before use |
| Agent fan-out hits account usage limits | Medium | Focused workflows; this file is the hand-off |
| Neon scale-to-zero cold starts | Low | Small pool, short connect timeout, skeleton states cover latency |
| Filtered HNSW recall | Low | Exact scan at current scale; `hnsw.iterative_scan` documented for growth |

## Hand-off log

- 2026-11-29 — SPEC and PLAN written. A 6-agent research workflow hit the 5-hour usage limit and returned nothing; vendor facts verified inline instead (T0.3):
  - Versions: TS 6.0 (typescript-eslint caps <6.1), ESLint 9 (jsx-a11y lacks 10), graphql 16 (graphql-armor plugins depend on graphql ^16 directly), React Router 8 (no v8 breaking changes affect a SPA data router; import from `react-router`).
  - OpenAI v7: Responses API; `tools: [{type:'function', name, parameters, strict:true}]`, `tool_choice: {type:'function', name}`; output item `{type:'function_call', name, arguments, call_id}`; `reasoning.effort` includes `none`. `gpt-6-luna` $0.10/$0.50 per 1M (reasoning model). Strict schemas: no `minLength`/`maxLength`; nullable via type arrays.
  - Stripe v23 pins `2026-11-18.endive`; `payment_method_types` removed → `allowed_payment_method_types`; `expires_at` 30 min–24 h; `idempotencyKey` request option; `webhooks.constructEvent` / `generateTestHeaderString`; config `host/port/protocol` for fakes.
  - Vercel: Node helpers on by default (`NODEJS_HELPERS=0` opt-out); we use Build Output API v3 with `shouldAddHelpers: false`. Node 22/24/26 available; `engines` selects.
  - is-a.dev: `domains/<name>.json` + `_vercel.<name>.json` TXT; site must be live; PR text must not be AI-generated.
  - Neon free: 1 GB + 100 CU-h per project; Upstash free: 256 MB, 500K cmds/month, TCP OK.
- 2026-11-29 — M1 complete (T1.1–T1.8). Decisions made while building, now reflected in SPEC: SDL lives in `typedefs.ts` (generated `schema.graphql` for review); one security-headers module instead of helmet, shared with the Vercel route config; Vercel entry is `apps/server/src/vercel.ts` bundled by esbuild into `.vercel/output/functions/api.func`; no `pgcrypto`; one pending hold per tenant (partial unique index); global AI budget is a 24 h sliding window in the limiter; ESLint 10 with `eslint-plugin-jsx-a11y-x`; `minimatch` forced to 11.0.9 inside dev tooling (GHSA-g3hv-75wg-m249) so `npm audit` is clean. Visual QA in Chrome at 320/375/1280 px found and fixed: page-wide horizontal scroll at 320 px (grid min-content), misaligned table baselines, footer stretching to fill the viewport, StrictMode moving focus on first load (now covered by a test), skeleton overflow at phone width.
- 2026-12-02 — M2 complete (T2.1–T2.4), in nine commits from `00070e7` to `0f5b0e8`. The fix, server and web commits were each type-checked, linted and tested on their own in a scratch worktree.
  - Security review: three reviewers (OAuth, sessions, authz) covered the server auth. The verify stage was lost to the weekly usage limit, so each finding was reproduced by hand against the installed packages before fixing. Fixed, each with a test that fails without the fix:
    - Yoga's default CORS reflected any Origin with credentials.
    - Non-JSON bodies bypassed the 64 kB limit; Yoga's own default is 25 MB.
    - `safeReturnTo` turned `/.//evil.example` into `//evil.example`.
    - Google timeouts plus the library's forced retries could exceed Vercel's 30 s limit.
  - Partly addressed: the email-exposure schema test is done; object-level RBAC fixtures are in the M2 notes above.
  - Visual QA (375/768/1280, plus 320 for the header) found and fixed:
    - the wordmark colliding with the account button at 320 px;
    - the nav shifting when the account slot was empty;
    - a stale `?error` in the header's sign-in link;
    - the menu button's accessible name;
    - the fieldset legend sitting on the rule;
    - an empty live region adding a gap;
    - dev sign-in rows stacking on phones.
  - Sign-out from a signed-in-only page raced the guard's redirect to /sign-in. It is now fixed with `navigate('/', { flushSync: true })` and the DOM `RouterProvider`.
- 2026-12-03 — T3.1 done in four commits (`50f1d6a`…`258e2ee`); the two in-between states were type-checked and tested on their own in a scratch worktree. Mutation-tested by hand: breaking the keyset comparison or the hold-expiry comparison fails the integration suite. Full gate green: 199 unit/web tests, 224 integration tests, build.

- 2026-12-07 — M3 complete. Checked four public listing types, Home, About, sign-in, the landlord dashboard and the new/edit forms in Chrome at 320, 375, 768 and 1280 px. Created, edited, published and archived a local listing. The built listing page loaded OpenStreetMap tiles under the shared CSP. Form validation loads with the editor, reducing the initial JS bundle from 529 to 436 kB. The sample disclosure is beside the listing deposit. Put test-card instructions there when adding Reserve in M5.

- 2026-12-07 — M4 search uses the OpenAI Responses and embeddings clients, bounded SQL, pgvector and Redis. Verified with HTTP fixtures and a real Postgres/Redis integration test. Checked search, sorting controls and removable filters in Chrome. The owner can run npm run smoke:openai with their key for a live provider check.

- 2026-12-08 — Codex session (no hand-off notes; reconstructed from its commits). M5 server: holds, Checkout and the webhook with refund obligations and `payment_review` (`95ee7d8`, migrations 0003–0004). First reserve and bookings UI (`d9f94b8`). Offline fakes, Playwright with axe at 375/768/1280, the Dockerfile and the CI image smoke test (`f490bfd`). Search uses Waterloo dates and refreshes after edits (`968bea1`). Map tiles moved from CARTO, which now needs a key, to OpenStreetMap muted with a CSS filter, with the CSP updated to match. Drafts of README, ARCHITECTURE and DEPLOY were left uncommitted.
- 2026-12-09 — Picked up from Codex. Full gate green on its state first.
  - Booking UI reworked (`748aefa`). The reserve panel answers every viewer: signed out, no role yet, landlord, tenant with their own hold. Test-card details sit beside it. The bookings ledger is shared by tenant and landlord views. The detail page has state copy for both sides and polls every 3 s while payment is pending (the test fails if polling is removed). `accf16a` stops wrapped lease dates from indenting.
  - Checked in Chrome at 375 and 1280: listing reserve states, the tenant and landlord ledgers and the detail page. Found and fixed: the list's default indent, "p.m.." doubled stops, the wrap indent and an unlabelled tenant name.
  - `5cde983`: three tests asserted focus as soon as the next page's heading appeared. Navigation renders in a transition, so the focus effect can run a macrotask later. It failed once in seven full runs on a loaded machine; the tests now wait for focus.
  - T6.3 security pass. Reviewed checkout, cancel, the webhook and the booking resolvers. Signature on the raw body, live mode refused, other integrations' events ignored, event IDs de-duplicated in the same transaction, amount, currency and session checked under the listing and booking locks, success URLs from config, tenant-only and rate-limited checkout, booking reads limited to the tenant and listing owner, landlords see only the tenant's name. Masked errors, log redaction, cookies and headers confirmed. No defects found. `npm audit` showed four low findings from the pinned dev-tool minimatch; `a439254` raises the pin and the audit is clean.
  - Lighthouse (mobile, dev server): accessibility and best practices 100 on Home and a listing. SEO 100 after adding `robots.txt` (`cb37534`). Performance wasn't measured on the dev server; the production JS entry is 453 kB (140 kB gzip).
  - Docs finished (`3a9ba3b`). SETUP has its sign-up links, quotas and OpenAI cost estimate back, checked on 9 December 2026.
  - Vercel: every deployment since the rebuild fails, and the CLI here isn't signed in, so the logs couldn't be read. The likely cause is a Root Directory still set to `fullstack_property_rental/`, removed in `efcfdc4`: Vercel's builds fail while the same output assembles in CI. DEPLOY.md's first section lists the settings to change.
  - Gate: lint, typecheck, format, codegen, 330 unit/web tests, 235 integration tests, build, E2E 3/3.
- 2026-12-10 — Owner signed the Vercel CLI in (device login). The build log confirmed the cause: "The specified Root Directory "fullstack_property_rental" does not exist". Cleared Root Directory and the Vite framework preset through the Vercel API (Node was already 24.x, no overrides) and deployed `main`: READY. The site's pages and `robots.txt` load publicly at https://e-commerce-project-nine-pink.vercel.app; per-deployment URLs stay behind Vercel Authentication. `/api/health` returns 500 because no environment variables exist yet (runtime log: `DATABASE_URL is required`). Set `APP_URL` for Production; the provider secrets wait on the owner's accounts.
- 2026-12-10 — Neon linked with the `neon` CLI (`neon init --no-config`, so no `neon.ts`): project `dawn-hat-21236430`, renamed "Waterloo Rentals", Postgres 18 in aws-us-east-1. Its connection strings live in the git-ignored `.env.production.local`. `neon init` writes `.env.local`, which was moved because the root `.env` files feed local dev and seeding. Migrations 0001–0004 apply cleanly on Postgres 18 (CI still tests 17), and the seed loaded 53 listings without embeddings (no OpenAI key yet). Vercel still lacks `DATABASE_URL` and the other provider variables. README and SPEC now describe the product and its requirements rather than a portfolio piece.
- 2026-12-10 — Renamed the Vercel project `e-commerce-project` to `waterloo-rentals`, added the `waterloo-rentals.vercel.app` production domain and pointed `APP_URL` at it. The old `e-commerce-project-nine-pink.vercel.app` hostname still serves the same deployment, but sign-in and checkout redirects use `APP_URL`.
- 2026-12-12 — Provider setup through the owner's Chrome. Google: project `waterloo-rentals`, External consent screen in testing (owner is the test user), scopes openid/email/profile, web client `waterloo-rentals-web` with the four redirect URIs. Stripe: account named for the owner, sandbox "Waterloo Rentals", secret key `waterloo-rentals-server` (full access except sensitive operations, so it starts with `rk_test_`), snapshot webhook `we_1UljmUQ9qIFliGo6funSdSTO` for the four checkout events. Upstash TCP URL copied. All six production variables are set on Vercel as sensitive values; values went from the dashboards to the git-ignored `.env.production.local` through the clipboard and never into chat. The first redeploy failed with `DATABASE_URL must be a postgres:// connection string` because the Neon CLI writes the URL in quotes and the upload kept them; re-uploaded unquoted. `/api/health` now returns ok for db and redis, listings load over GraphQL, Google sign-in redirects with the new client and the webhook rejects unsigned posts with 400. Neon was already migrated (4) and seeded (53 listings). Upstash runs in ca-central-1 while Neon and the functions are in us-east-1.
- 2026-12-12 — Launch checks and fixes. The old `e-commerce-project-nine-pink.vercel.app` project domain now redirects (308) to `waterloo-rentals.vercel.app` with path and query. Google's Branding page now has the home page, a new `/privacy` policy (contact: the owner's work address, owner's choice) and both hostnames as authorized domains; the OAuth app is **In production** without verification (basic scopes, no logo). Signed in with Google as a tenant: search, filter removal across a reload and the listing page all pass. Checkout showed the account owner's name plus "sandbox" because a sandbox can't set its public business name before activation, so sessions now set `branding_settings.display_name` (checked against the real sandbox first), and the line item printed the exclusive move-out date; it now reads "Lease Sep 1, 2027 – Apr 30, 2028" (`c1bf679`). A review of the privacy page against the server added that listings show the landlord's name and photo, landlords see the renter's name, the session slides to 30 days after the last visit and hashed IP keys live up to a day (`725613c`). The landlord check found a real bug: a tab opened before a deploy hit "Something went wrong" on the lazy landlord page because the old hashed chunk 404s; the app now reloads once on `vite:preloadError` (`3f698f7`). Landlord flow then passed: draft hidden signed out, published and visible signed out (first in the newest list), Tenant bookings empty, unpublished and hidden again; the test listing stays as the owner's private draft. Unrelated Checkout sessions reach the webhook and are acknowledged without a booking change. `waterloo-rentals.is-a.dev` is free and is added to the Vercel project (unverified until the registry publishes its records). The downloaded Google client JSON was deleted. Owner decisions: no Google secret rotation, no OpenAI key for now.
- 2026-12-13 — With the owner's approval, history was rewritten once to drop the co-author trailer from commit messages. `git filter-branch` kept every author, date and tree, but every commit ID changed. The IDs in this plan, DEPLOY.md and `.gitleaksignore` now point at the new commits (`c163d14`). CI passed, including the secret scan over the full history. The owner dropped is-a.dev: its terms are against pull requests made with AI tools.
- 2026-12-16 — The owner paid a test deposit on the live site for "Room in a two-bedroom apartment near campus" (Sep 1, 2027 – Apr 30, 2028, $950). `checkout.session.completed` confirmed the booking in the same second it arrived, and Stripe showed the session paid with no deliveries pending. Resending the event through the Stripe API was delivered and changed nothing: one booking for the session, one event row, no payment review and the same confirmation time. Every launch check has now passed.
