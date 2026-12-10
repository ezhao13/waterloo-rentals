# Waterloo Rentals

A rental marketplace for Waterloo, Ontario. Tenants search by campus, rent and lease preferences, inspect a floor plan and reserve a term by paying a deposit through Stripe Checkout (test mode). Landlords publish listings and see bookings on their properties.

## Run locally

Use Node.js 24, npm and Docker Compose. From the repository root, copy `.env.example` to `.env` for a fresh checkout (`Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` in a POSIX shell). Keep the supplied local database and Redis URLs.

```sh
npm ci
docker compose up -d --wait db redis
npm run db:migrate
npm run db:seed
npm run dev:offline
```

Open [localhost:5173](http://localhost:5173). Try “Furnished room near Laurier,” open an available listing and use the local tenant sign-in to reserve it. **Complete test payment** on the local checkout page sends a signed webhook. Sign in as the test landlord to create a draft, publish it and view tenant bookings.

Offline mode runs local substitutes for the OpenAI and Stripe APIs. For local vector ranking, keep the app running and run `npm run db:embed:offline` in a second terminal. The local model has its own name so the provider backfill can recognize and replace its vectors.

## Verify a change

```sh
npm run lint
npm run typecheck
npm run format:check
npm run codegen:check
npm test
npm run test:integration
npm run build
npx playwright install chromium
npm run test:e2e
npm run build:vercel -- --skip-build
```

Integration and browser tests use isolated databases on the local PostgreSQL instance and key prefixes in Redis. The production image serves the web app and API together. GitHub Actions starts the image and checks the health endpoint, a client-side route and the runtime user. [CI workflow](.github/workflows/ci.yml)

## Project guide

| Location | Contents |
| --- | --- |
| `apps/web` | React interface, typed GraphQL documents and component tests |
| `apps/server` | Express, GraphQL schema and resolvers, migrations, seed data, search and booking services |
| `packages/shared` | Validation, lease dates, campus locations and shared types |
| `e2e` | Chromium user journeys, accessibility checks and local provider fixtures |

Read the [architecture](docs/ARCHITECTURE.md) for design decisions, the [accounts checklist](docs/SETUP.md) for provider keys, the [deployment guide](docs/DEPLOY.md) for publishing, the [spec](docs/SPEC.md) for requirements, and the [implementation plan](docs/PLAN.md) for verified milestones and outstanding work.
