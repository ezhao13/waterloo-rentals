# Accounts and keys (owner checklist)

Everything here is on a free plan except OpenAI, which bills per use and is optional (without a key,
search uses its keyword fallback). Prices and quotas below were checked on 9 December 2026; providers
change them, so glance at the linked pricing pages before signing up.
Local development and CI run without provider accounts.
`npm run dev:offline` and the CI pipeline use local fakes for OpenAI and Stripe and a dev-only
sign-in instead of Google.

**Where secrets go:** copy `.env.example` to `.env` in the repo root and fill it in. `.env` is
git-ignored. For production, the same names go into Vercel → Project → Settings → Environment
Variables (see `docs/DEPLOY.md`). Never paste a secret into chat or a commit; `npm run env:check`
reports which variables are set without printing their values.

| Service | What you get | Env vars | Cost |
|---|---|---|---|
| Google Cloud (OAuth) | Web OAuth client | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Free |
| Stripe (test mode) | Test secret key, webhook signing secret | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Free (test mode) |
| OpenAI | Project API key | `OPENAI_API_KEY` | Pay-as-you-go (only paid item) |
| Neon (Postgres + pgvector) | Pooled + direct connection strings | `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Free plan |
| Upstash (Redis) | TLS Redis URL | `REDIS_URL` | Free plan |
| Vercel | Hosting | (set the vars above in Vercel) | Hobby plan, free |

Use the **same region everywhere: AWS us-east-1 (N. Virginia)**. Vercel's default function region
is Washington, D.C. (`iad1`), right next to it, which keeps database and Redis round-trips short.

---

## 1. Google OAuth client

1. Go to <https://console.cloud.google.com/>, sign in, and create a project named **Waterloo Rentals** (project picker → *New project*).
2. Open **Google Auth Platform** (search for it in the top bar, or *APIs & Services → OAuth consent screen*, which redirects there). Click **Get started**:
   - *App information:* App name `Waterloo Rentals`, user support email = your email.
   - *Audience:* **External**.
   - *Contact information:* your email. Accept the policy → **Create**.
3. **Data access** → *Add or remove scopes* → tick `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` → *Update* → *Save*. These are non-sensitive scopes, so no Google verification is needed for them.
4. **Clients** → **Create client** → Application type **Web application**, name `waterloo-rentals-web`.
   - **Authorized redirect URIs** (add all four; they must match exactly, no trailing slash):
     - `http://localhost:5173/api/auth/google/callback` (local Vite dev)
     - `http://localhost:4000/api/auth/google/callback` (Docker / production build locally)
     - `https://waterloo-rentals.is-a.dev/api/auth/google/callback` (production)
     - `https://waterloo-rentals.vercel.app/api/auth/google/callback` (the live Vercel site)
   - *Authorized JavaScript origins* are not needed (the OAuth flow runs on the server).
   - Click **Create**, then **copy the client secret immediately or download the JSON**. Google may not show the secret again, and if you lose it you'll need to make a new one. Put the values in `.env` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
5. **Audience** → while the app is in *Testing*, only listed **test users** (up to 100) can sign in. Add your own Google account now. When the site is live, fill in **Branding** first (home page `https://waterloo-rentals.vercel.app`, privacy policy `https://waterloo-rentals.vercel.app/privacy`, and both hostnames as authorized domains; no logo, since a logo requires verification), then click **Publish app** so anyone can sign in. With only the three basic scopes, publishing does not require verification. Google may show the domain rather than your logo/name until you do the optional brand verification.
6. Redirect-URI changes can take a few minutes to propagate.

## 2. Stripe (test mode only)

1. Create an account at <https://dashboard.stripe.com/register>. You do **not** need to activate payments or enter business details; test mode works immediately. One account can serve several projects: give each project its own sandbox. This project's sandbox is named **Waterloo Rentals** (sandbox menu → *Settings* → *Business* → *Account name*). A sandbox can't set its public business name before activation, so each Checkout session sets `branding_settings.display_name` to "Waterloo Rentals" instead; receipts and the browser tab title still use the account's public name.
2. In that sandbox, open **API keys** → **Create secret key** → *Building your own integration* → **Full access, except sensitive operations** (Checkout Sessions, refunds and webhook endpoints stay writable; payouts and transfers do not). Name it `waterloo-rentals-server`. Stripe shows the key once, so copy it straight into `.env` as `STRIPE_SECRET_KEY`. Limited keys start with `rk_test_` and full-access keys with `sk_test_`; the server accepts either and refuses live keys. The publishable key is not needed because we redirect to Stripe-hosted Checkout.
3. **Local webhooks:** install the Stripe CLI (<https://docs.stripe.com/stripe-cli>), or use Docker with no install (shown below). Then run:
   ```bash
   stripe login
   stripe listen --forward-to localhost:4000/api/stripe/webhook
   # or, with Docker:
   docker run --rm -it stripe/stripe-cli listen --api-key <sk_test_...> --forward-to host.docker.internal:4000/api/stripe/webhook
   ```
   It prints a signing secret `whsec_...`; put it in `.env` as `STRIPE_WEBHOOK_SECRET`. Keep the command running while you test checkout locally.
4. Register the production sandbox destination, select the four checkout events and set its signing secret as described in [DEPLOY.md](DEPLOY.md).
5. Test cards: `4242 4242 4242 4242` (success), `4000 0000 0000 9995` (declined), `4000 0025 0000 3155` (3-D Secure). Any future expiry, any CVC, any postal code.

## 3. OpenAI (the only paid service)

1. Sign in at <https://platform.openai.com/>. Under **Settings → Billing**, add a payment method or prepaid credits (the minimum top-up is fine).
2. Set a project budget alert in **Settings → Limits** (for example a $5 monthly budget with an email at 50 %). Expected spend for this site is well under $1 a month ([pricing](https://developers.openai.com/api/docs/pricing)):
   - search parsing uses `gpt-6-luna` at $0.10 / $0.50 per million input / output tokens, roughly $0.0001 per uncached search;
   - embeddings use `text-embedding-3-small` at $0.02 per million tokens, so embedding every sample listing costs a fraction of a cent;
   - repeated searches come from the Redis cache, and the app stops calling the model after `AI_DAILY_BUDGET` calls (default 1,500) in a rolling day, which caps the worst case near $0.15 a day.
3. Create a **project** named `waterloo-rentals` (project picker → *Create project*). Optionally, under the project's **Limits**, restrict allowed models to `gpt-6-luna` and `text-embedding-3-small`.
4. In that project: **API keys → Create new secret key** (owned by you, permissions *All* or *Restricted* with Model capabilities + Responses + Embeddings). Copy it once into `.env` as `OPENAI_API_KEY`.
5. Run `npm run smoke:openai` with the intended project key to check one parse and one embedding.

## 4. Neon (PostgreSQL + pgvector)

1. Sign up at <https://neon.com/> (GitHub sign-in is fine) and keep the **Free** plan: per project, 1 GB of storage and 100 CU-hours of compute a month, scaling to zero after 5 idle minutes. That is ample here, and Free never bills overages ([pricing](https://neon.com/pricing)).
2. Create a project `waterloo-rentals`, Postgres **17**, region **AWS US East 1 (N. Virginia)**.
3. **Connect** → pick the `neondb` database and the default role:
   - toggle **Connection pooling ON** → copy the string (host contains `-pooler`) → `DATABASE_URL`;
   - toggle **Connection pooling OFF** → copy → `DATABASE_URL_UNPOOLED` (used for migrations and seeding).
   Keep `sslmode=require` in both strings.
4. You don't need to enable pgvector by hand; migration `0001` runs `CREATE EXTENSION IF NOT EXISTS vector` (and `btree_gist`, `citext`).
5. [DEPLOY.md](DEPLOY.md) runs the migrations and the seed once against Neon from your machine. Run the seed again each term to move the sample lease dates forward; it updates the same rows.

## 5. Upstash (Redis)

1. Sign up at <https://console.upstash.com/> and keep the **Free** plan: one database, 256 MB, 500K commands a month, no card required ([pricing](https://upstash.com/pricing/redis)). Adding a card switches the database to pay-as-you-go, so don't.
2. **Create database** → name `waterloo-rentals`, type **Regional**, region **AWS us-east-1**, TLS on (default).
3. On the database page, find the connection string for clients like ioredis. It looks like `rediss://default:<password>@<host>.upstash.io:6379` (note `rediss` = TLS). Put it in Vercel as `REDIS_URL`. Locally, keep `redis://localhost:6379` (Docker); you only need the Upstash URL in production.

## 6. Vercel

1. The repository is already linked to the Vercel project **waterloo-rentals** on the free Hobby plan. If you start over, sign up at <https://vercel.com/signup> with GitHub and import the repository.
2. Follow the project settings, environment variables and deployment checks in [DEPLOY.md](DEPLOY.md).

## 7. is-a.dev subdomain (after the site is live on Vercel)

is-a.dev only approves sites that are already working ("at least somewhat complete … not blank"),
so this is the last step, covered in detail in `docs/DEPLOY.md`. In short: add the domain in
Vercel, then open a PR to `is-a-dev/register` with `domains/waterloo-rentals.json` (A or CNAME
record Vercel gives you) and `domains/_vercel.waterloo-rentals.json` (Vercel's TXT verification),
plus a screenshot and link. Their README asks that the PR text **not** be AI-generated, so write
that description yourself.

---

## What to fill in, and where

| Variable | Local `.env` | Vercel (Production) | Notes |
|---|---|---|---|
| `APP_URL` | `http://localhost:5173` | already set: `https://waterloo-rentals.vercel.app` | Switch to the is-a.dev name once it is approved. |
| `DATABASE_URL` | docker default | Neon pooled | |
| `DATABASE_URL_UNPOOLED` | (empty) | — (only used from your machine) | Neon direct, for migrate/seed |
| `REDIS_URL` | docker default | Upstash `rediss://…` | |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | yes | yes | |
| `OPENAI_API_KEY` | optional | optional | Enables model-backed search and embeddings |
| `STRIPE_SECRET_KEY` | optional | yes (`rk_test_…` or `sk_test_…`) | |
| `STRIPE_WEBHOOK_SECRET` | from `stripe listen` | from the dashboard endpoint | different values |
| `ENABLE_DEV_LOGIN` | `true` | **do not set** | ignored in production anyway |

GitHub Actions needs **no** secrets: CI runs against Docker service containers and local fakes.
