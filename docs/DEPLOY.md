# Deploy Waterloo Rentals

The repository is connected to the Vercel project **waterloo-rentals** in the **ezhao14** scope. Use that project's stable production hostname for the first launch. The custom hostname can follow once the site works publicly. [Vercel project](https://vercel.com/ezhao14/waterloo-rentals)

## Project settings

The production hostname is **https://waterloo-rentals.vercel.app**, and `APP_URL` is already
set to it for Production. The project's first hostname, `e-commerce-project-nine-pink.vercel.app`, is a project domain that redirects permanently (308) to it, keeping the path and query. The build settings were corrected on 10 December 2026 and should stay like this
in **Project → Settings → Build and Deployment**:

1. **Root Directory:** empty, so the build runs from the repository root. (It used to point at
   `fullstack_property_rental/`, which commit `0444991` removed, and every build failed.)
2. **Framework Preset:** **Other**.
3. **Build Command, Install Command, Output Directory:** no overrides. The repository's `vercel.json`
   sets `npm ci` and `npm run build:vercel`, and the build writes `.vercel/output` itself.
4. **Node.js Version:** **24.x**.

The site's pages already load. Until the variables below are set, the API function refuses to start:
every `/api` request (including `/api/graphql`) returns an error, and the function's runtime logs name the first
missing variable.

## Prepare the database and providers

1. `APP_URL` is `https://waterloo-rentals.vercel.app`. All callback URLs below use this same origin.
2. Create a PostgreSQL 17 database with pgvector on Neon and a TLS Redis database on Upstash. Choose nearby regions. Use the pooled Neon URL for application traffic and the direct URL for migrations. The database user running migrations needs permission to install the extensions in migration 0001. [Provider setup](SETUP.md)
3. In the Google web OAuth client, register the exact redirect URI `<APP_URL>/api/auth/google/callback`. Add the account being used for smoke testing to the test audience if the OAuth app is in testing.
4. In the Stripe sandbox, register a **snapshot** webhook destination at `<APP_URL>/api/stripe/webhook`. Select `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded` and `checkout.session.async_payment_failed`. Copy the endpoint's signing secret into the production environment. [Stripe webhook setup](https://docs.stripe.com/webhooks)
5. Set these variables in the Vercel **Production** environment. Keep secrets in the provider dashboards and a git-ignored local environment file.

| Variable | Production value |
| --- | --- |
| `APP_URL` | Canonical HTTPS origin |
| `DATABASE_URL` | Pooled Neon URL with TLS |
| `REDIS_URL` | Upstash TCP URL beginning with `rediss://` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google web application credentials |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Sandbox secret key and this destination's signing secret |
| `OPENAI_API_KEY` | Optional project key for model-backed search |
| `AI_DAILY_BUDGET` | Desired rolling 24-hour cap on search model calls |
| `DATABASE_URL_UNPOOLED` | Direct Neon URL for the local migration and seed commands below |

For the first launch, copy these settings into a local `.env.production.local` with the direct database URL included. Use a clean shell so previously exported local variables cannot take precedence. Check the target project and database in Neon before running the writes. From the repository root:

```sh
npm ci
node --env-file=.env.production.local --import tsx apps/server/src/config/env-check-cli.ts --production
node --env-file=.env.production.local --import tsx apps/server/src/db/migrate-cli.ts
node --env-file=.env.production.local --import tsx apps/server/src/db/seed/seed-cli.ts
```

When the seed sees an OpenAI key, it also embeds new or changed listing text and incurs model usage. To refresh embeddings after later edits, run `node --env-file=.env.production.local --import tsx apps/server/src/db/seed/embed-cli.ts`. Run the seed each academic term to roll the sample listings forward, then refresh the embeddings. The smoke command `node --env-file=.env.production.local --import tsx apps/server/scripts/smoke-openai.ts` checks one parse and one embedding. The Stripe counterpart, `apps/server/scripts/smoke-stripe.ts`, checks sandbox API access by reading Checkout Sessions.

## Deploy from main

With the settings above, the build creates `.vercel/output/config.json`, the static files and the bundled `api.func`. CI assembles the same output on every push, so a build that passes CI but fails on Vercel points at project settings or environment variables. [Vercel Build Output API](https://vercel.com/docs/build-output-api)

A push to `main` triggers the linked project. After changing project settings or environment variables, redeploy that commit. If the deployment fails, open its **Build Logs** in the signed-in project. Confirm the selected commit, root directory and Node version. A green GitHub Actions run verifies the repository build. Vercel records deployment status separately.

## Verify the public site

- Open `<APP_URL>/api/health` from a signed-out browser. Expect JSON with `status`, `db` and `redis` all equal to `ok`. A Vercel sign-in screen means the URL is protected. Check the canonical production alias and its deployment protection settings. The public site and Stripe webhook both need to be reachable.
- Search “Furnished room near Laurier,” remove a filter, refresh the resulting URL and open a listing. Confirm the current lease term, deposit, floor plan and map.
- Sign in with Google as a tenant. Reserve an available listing and complete Stripe Checkout with the test card shown on the listing. Expect **Confirmed** on return, the same booking in **Your bookings**, and a successful delivery on the matching Stripe event. Resend that event once and verify that the account still shows one booking.
- As a landlord, publish a draft and open it in a signed-out window. Check reservations received in **Tenant bookings**. Check the payment-review table and Stripe's delivery history if the deposit or session differs from the booking.
- To retry unsettled refunds against that environment, run `node --env-file=.env.production.local --import tsx apps/server/scripts/reconcile-refunds.ts`. It checks the provider for an existing refund before attempting another.

## Add the requested hostname

The requested name is `waterloo-rentals.is-a.dev`. The registry accepts applications from non-commercial developer projects and reviews the working site. Approval is discretionary. Keep the stable Vercel URL available during review. [Registration terms](https://github.com/is-a-dev/register/blob/main/TERMS_OF_SERVICE.md)

Once the site passes the public checks, add the hostname to the Vercel project. Use the exact DNS and verification values Vercel supplies. The hostname was added on 12 December 2026, and Vercel asked for `CNAME cname.vercel-dns.com` on `waterloo-rentals` and `TXT vc-domain-verify=waterloo-rentals.is-a.dev,7074327641bfcf6e66ab` on `_vercel.waterloo-rentals`. The registry uses `domains/waterloo-rentals.json` and, for Vercel verification, `domains/_vercel.waterloo-rentals.json`. The owner writes the registration request in their own words and includes the working link and screenshot. After DNS and HTTPS are active, add the new Google callback and Stripe destination, update `APP_URL` and the signing secret together, redeploy, and repeat the public checks. [Vercel registration guide](https://docs.is-a.dev/guides/vercel/) · [Registry instructions](https://github.com/is-a-dev/register)

## Run the production container locally

With local PostgreSQL migrated and seeded, place the Google and Stripe sandbox settings in the root `.env`. Stop any development API using port 4000, then run `docker compose --profile app up --build`. Open [localhost:4000](http://localhost:4000). For browser testing without provider accounts, use the offline instructions in the [README](../README.md).
