# Implementation Plan: Waterloo Rentals V1

Source spec: [`docs/SPEC.md`](SPEC.md). Owner-facing setup: [`docs/SETUP.md`](SETUP.md).

## Status (keep this block current — it is the hand-off for the next session)

| | |
|---|---|
| **Current milestone** | M1 — foundation |
| **Last updated** | 2026-11-29 |
| **Done so far** | M0: SPEC, PLAN, SETUP, .env.example; vendor facts verified (see hand-off log) |
| **Next step** | T1.1 repo restructure + tooling |
| **Blocked on owner** | Nothing yet (accounts are needed only for the live deploy; local dev and CI run on fakes) |

Conventions for updating: tick tasks as they land (`[x]`), add the commit short-SHA after the task,
and append one line to the hand-off log at the bottom at the end of every session or milestone.

## Overview

Rebuild the repo into an npm-workspaces monorepo (`apps/web`, `apps/server`, `packages/shared`,
`e2e`) delivering the four resume claims R1–R4 in SPEC §1. The work is ordered so that the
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
- [ ] T1.1 Repo restructure: `git rm` committed `dist/` and old apps, root workspaces `package.json`, `.gitignore`, `.editorconfig`, Prettier, base `tsconfig`, ESLint flat config.
  *Accept:* `npm install`, `npm run lint`, `npm run typecheck` pass. *Verify:* run them.
- [ ] T1.2 `docker-compose.yml` (pgvector + Redis), Zod env config, pino logger, `env:check`.
  *Accept:* `docker compose up -d db redis` healthy; server refuses to boot on invalid env / live Stripe key (unit test).
- [ ] T1.3 DB: pool, Kysely types, migration 0001 (all tables, constraints, indexes), migrate script, per-test-file database harness.
  *Accept:* migration applies on a clean DB; integration test proves the exclusion constraint rejects overlapping active bookings.
- [ ] T1.4 Server skeleton: `createApp`, helmet/CSP, trust proxy, health, error handler, Yoga at `/api/graphql` with the full SDL, scalars, `@auth`/`@public` directive transformer + coverage test, GraphQL hardening plugins, CSRF prevention, codegen (server + web).
  *Accept:* `GET /api/health` 200; `{ me }` → null; directive-coverage test fails if a root field lacks a policy.
- [ ] T1.5 Redis: client, Lua sliding-window limiter with in-memory fallback, JSON cache helpers.
  *Accept:* unit + integration tests for window math, atomicity under concurrency, fallback when Redis is down.
- [ ] T1.6 `packages/shared`: landmarks, limits, listing-input schema, search-filter schema + strict JSON schema for the model.
  *Accept:* unit test proves the JSON schema and Zod schema agree on fields, enums and bounds.
- [ ] T1.7 Web skeleton: Vite/React/Router/Query, typed GraphQL fetcher, tokens + fonts, layout (demo banner, header, footer), primitives (Button, Field, Select, Checkbox, Skeleton, EmptyState, ErrorState), 404 + route error.
  *Accept:* shell renders; DevTools screenshots at 375 px and 1280 px reviewed and fixed.
- [ ] T1.8 CI: lint, typecheck, codegen drift check, unit, integration (service containers), build, `npm audit`, gitleaks.
  *Accept:* green run on GitHub.
- **Checkpoint M1:** all checks green locally and in CI → push.

### M2 — Auth and RBAC (vertical slice)
- [ ] T2.1 Sessions: create/lookup/slide/revoke, hashed tokens, cookie helpers, user in GraphQL context.
- [ ] T2.2 Google OAuth start/callback (state, PKCE, ID-token verification, safe `returnTo`), auth rate limit; tests with msw-mocked Google endpoints.
- [ ] T2.3 Guarded dev login, `signOut`, `chooseRole`, `me`; RBAC matrix integration test.
- [ ] T2.4 Web: sign-in, welcome (role choice), account page, header account menu, role-guarded routes. DevTools check.
- **Checkpoint M2:** sign in (dev login locally), choose role, guarded pages behave; push.

### M3 — Listings and demo data
- [ ] T3.1 Listings repository/service/resolvers: `listing`, `listings` (cursor pagination), `myListings`, create/update/setStatus with ownership; availability derivation; landmark distances; integration tests.
- [ ] T3.2 Seed: fictional demo landlords + ~50 realistic Waterloo listings (terms computed from today), embeddings when `OPENAI_API_KEY` is set; `npm run db:seed`; backfill script for embeddings.
- [ ] T3.3 Web: floor-plan generator, listing rows, listing page (facts, plan, lazy map, term, deposit, availability). DevTools check.
- [ ] T3.4 Web: landlord dashboard + listing editor (shared Zod validation, server error mapping). DevTools check.
- **Checkpoint M3:** browse and manage listings end to end; push.

### M4 — AI search
- [ ] T4.1 Filter sanitizing + keyword fallback parser (unit tests incl. injection-style inputs).
- [ ] T4.2 OpenAI function-calling parser (forced strict tool call, timeout) + embeddings client; msw contract tests.
- [ ] T4.3 Kysely search query: hard filters, bound haversine distance, pgvector ranking; unit test asserts parameterization; integration test asserts ranking.
- [ ] T4.4 Redis caching (parse, embedding, results with listings-version) + AI rate limits + daily budget + graceful fallback; integration tests.
- [ ] T4.5 Web: search line, example queries, interpreted filter tokens (remove/edit → re-query without the model), results, URL state, all states. DevTools check.
- **Checkpoint M4:** "2-bed under $1000 near campus" returns sensible ranked results locally (fake model) and via real OpenAI once a key exists; push.

### M5 — Bookings and Stripe
- [ ] T5.1 `startCheckout`: hold transaction, idempotent reuse, conflict handling, Checkout Session with idempotency key; concurrency integration test (two tenants, one wins).
- [ ] T5.2 Webhook: raw body, signature check, event de-dupe in the same transaction, guarded transitions, refund-on-conflict with idempotency key; tests for duplicate delivery, expiry, late payment.
- [ ] T5.3 `cancelBooking`, `myBookings`, `landlordBookings`, `booking(id)` + authorization tests.
- [ ] T5.4 Web: reserve panel, booking status page (polling until confirmed), my bookings, landlord bookings. DevTools check.
- **Checkpoint M5:** full reserve → pay (test card) → confirmed loop works locally with Stripe CLI when keys exist, and with the fake in CI; push.

### M6 — Hardening, E2E, delivery
- [ ] T6.1 Fake OpenAI + fake Stripe servers; `npm run dev:offline`.
- [ ] T6.2 Playwright: search → listing → checkout → confirmed; landlord creates + publishes; axe scans.
- [ ] T6.3 Security pass (headers/CSP, GraphQL limits, rate limits, cookies, validation audit, error masking, log redaction).
- [ ] T6.4 Accessibility + visual QA of every page at 375/768/1280 px with DevTools; Lighthouse.
- [ ] T6.5 Production `Dockerfile` (multi-stage, non-root) + compose `app` profile + CI image build and smoke test + CI E2E job.
- **Checkpoint M6:** CI fully green with all jobs; push.

### M7 — Docs and deploy hand-off
- [ ] T7.1 `docs/ARCHITECTURE.md` (why GraphQL, injection safety, webhook idempotency, double-booking, caching/rate-limit strategy, trade-offs).
- [ ] T7.2 `docs/DEPLOY.md` (Vercel, Neon migrations/seed, Upstash, env vars, is-a.dev PR, Google redirect URIs, Stripe webhook endpoint, smoke checklist).
- [ ] T7.3 Root README; final PLAN update.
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
| Filtered HNSW recall | Low | Exact scan at demo scale; `hnsw.iterative_scan` documented for growth |

## Hand-off log

- 2026-11-29 — SPEC and PLAN written. A 6-agent research workflow hit the 5-hour usage limit and returned nothing; vendor facts verified inline instead (T0.3):
  - Versions: TS 6.0 (typescript-eslint caps <6.1), ESLint 9 (jsx-a11y lacks 10), graphql 16 (graphql-armor plugins depend on graphql ^16 directly), React Router 8 (no v8 breaking changes affect a SPA data router; import from `react-router`).
  - OpenAI v7: Responses API; `tools: [{type:'function', name, parameters, strict:true}]`, `tool_choice: {type:'function', name}`; output item `{type:'function_call', name, arguments, call_id}`; `reasoning.effort` includes `none`. `gpt-6-luna` $0.10/$0.50 per 1M (reasoning model). Strict schemas: no `minLength`/`maxLength`; nullable via type arrays.
  - Stripe v23 pins `2026-11-18.endive`; `payment_method_types` removed → `allowed_payment_method_types`; `expires_at` 30 min–24 h; `idempotencyKey` request option; `webhooks.constructEvent` / `generateTestHeaderString`; config `host/port/protocol` for fakes.
  - Vercel: Node helpers on by default (`NODEJS_HELPERS=0` opt-out); we use Build Output API v3 with `shouldAddHelpers: false`. Node 22/24/26 available; `engines` selects.
  - is-a.dev: `domains/<name>.json` + `_vercel.<name>.json` TXT; site must be live; PR text must not be AI-generated.
  - Neon free: 1 GB + 100 CU-h per project; Upstash free: 256 MB, 500K cmds/month, TCP OK.
