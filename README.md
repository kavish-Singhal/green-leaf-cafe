# Green Leaf Cafe — mobile web app

One café, one owner, no app store. React + Vite + TypeScript + Tailwind on a
free static host; Supabase free plan for data, auth, realtime, edge functions and
image storage. **Pay at counter only** — no online payment, no SMS/OTP/email
sending, no paid maps, no other paid service.

## Current deployment (already set up)

- Supabase project: `fyfyovuwuxufhbpqnhtm` (name: green-leaf-cafe, region eu-west-1).
- Owner login email: `kavishsinghal321@gmail.com`. The password was given in chat;
  reset it in Supabase Dashboard → Authentication → Users if needed.
- 21 categories, 164 menu items (163 visible; `Mineral Water` is hidden until priced).
- All 5 Edge Functions deployed; storage buckets, RLS, realtime and grants are live.
- Verified end to end: owner login, customer registration, order creation with
  server-calculated totals, customer/owner/anonymous RLS isolation, status update,
  and test-data cleanup.

## What exists

- **Public menu** at `/` (no login). Table QR links like `/?table=7`; no parameter = Takeaway.
  Categories with sticky nav, search, veg marker (only if set), sold-out state, placeholder photos.
- **Cart** in `localStorage`, so it survives the login step at checkout.
- **Checkout gate** at `/checkout`: login/register happens here, never before browsing.
- **Live tracking** at `/track/:id`, plus past orders at `/orders`. Customer sees only their own orders (RLS).
- **Owner panel** at `/admin`: live orders board + sound, status changes, mark paid (Cash / UPI at counter), cancel,
  menu CRUD with browser-side image compression, printable table QR codes, customers list/export/reset/delete,
  sales summary/export, business settings.
- **Privacy Notice** at `/privacy`; consent checkbox at registration with timestamp stored.

## Important security notes

- Customer login uses a **synthetic email** (`91XXXXXXXXXX@customers.invalid`) and a password.
  **The phone number is NOT verified.** No OTP, SMS or email is ever sent.
  Email confirmation must be **disabled** in Supabase Auth settings.
- Forgot password: customer asks the owner; owner resets from `/admin` with an
  Edge Function using the service role. No automated recovery.
- The owner is identified by a row in `public.owners` and `is_owner()`.
  **No authenticated customer is ever treated as admin.**
- Order creation runs in the `create-order` Edge Function. It recalculates all
  totals from current DB prices. Browser-supplied amounts are never accepted.
- RLS is enabled on every table. Realtime is used only for: the customer's own
  order (one subscription), the owner's orders board, and the public menu.

## Local setup

1. `npm install`
2. Copy `.env.example` to `.env` and fill `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY` from Supabase Dashboard → Project Settings → API.
   The anon key is public; the service-role key must never appear in the front end or `.env`.
3. `npm run dev` (http://localhost:5173). Without a Supabase project the UI loads but data is empty.
4. `npm test` and `npm run build` should pass.

## Supabase project setup

1. Create a **Free** project at supabase.com. Pick the region closest to India.
2. Dashboard → Authentication → Providers → Email: **disable "Confirm email"**.
   Optionally enable rate limiting / captcha at the provider level.
3. SQL Editor → run `supabase/migrations/0001_initial.sql`, then `supabase/seed_menu.sql`,
   then `supabase/migrations/0002_owner_and_keepalive.sql` (read its comments).
   If using the CLI: `supabase link` then `supabase db push`.
4. Storage buckets `menu-images` and `branding` (both public) and their policies are
   created by `0001_initial.sql`, so nothing to do manually. Images are resized to WebP
   (max width 800px, quality 0.7) in the browser before upload, with a 1-year cache header.
5. Create Edge Functions from the `supabase/functions/` folder:
   `supabase functions deploy register-customer`, `login-customer`, `create-order`,
   `owner-reset-customer-password`, `delete-customer-data`.
   Set secrets: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (Supabase sets these automatically).
   Optional free captcha: set `TURNSTILE_ENABLED=true` and `TURNSTILE_SECRET`, then add your
   Turnstile widget in the registration form (not required by default).
6. Create the owner manually: Dashboard → Authentication → Users → Add user (email + password).
   Then run, replacing the id: `insert into public.owners (user_id) values ('<UUID>');`
   (For a brand-new project, `supabase db query --file supabase/create_owner.sql --remote=<ref>`
   creates the auth user and owner row in one step — see that file for the placeholder password.)

## Deploying the front end (recommended: Cloudflare Pages — free)

Why Cloudflare Pages: generous free bandwidth, fast global CDN, simple static
deploy, SPA fallback via `public/_redirects`, and no credit card needed.

1. Push this folder to a GitHub repo.
2. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git.
3. Build command: `npm run build`. Build output: `dist`.
4. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. Deploy. The included `_redirects` file makes `/admin`, `/track/...`, etc. work on refresh.

Netlify and Vercel also work with the same build command/output.

## Printing table QR codes

Open `/admin` → **Tables / QR**, choose the table count (default 10) and base URL
(defaults to the deployed site origin). Generate, then Print. Put one QR on each table.

## Keep-alive (important on the free plan)

Supabase pauses free projects after roughly 7 days of inactivity. Two free options
(use at least one):

- The included `.github/workflows/keepalive.yml` pings `/keepalive.html` and a
  Supabase REST read every 3 days. Add GitHub Secrets `KEEPALIVE_URL`,
  `SUPABASE_URL`, `SUPABASE_ANON_KEY`.
- In Supabase SQL editor: `select cron.schedule('glc-keepalive','*/5 * * * *', $$select 1$$);`
  if pg_cron is available on your plan.

## Free-tier limits we rely on (check your dashboard for current numbers)

- Supabase Free: ~500 MB Postgres, ~1 GB Storage, limited monthly egress and
  Edge Function invocations, project paused after ~1 week idle. Our usage is tiny:
  text orders, a few compressed photos, one short realtime subscription per viewer.
- Cloudflare Pages Free: limited builds per month and bandwidth; static files only.
- If the café outgrows this (many photos, heavy traffic, always-on demand), upgrade
  the smallest Supabase plan and/or move storage to a CDN; the code structure stays the same.
- **No paid service may be added without the owner's approval.**

## Tests

`npm test` runs 18 automated checks:
server-style total calculation, order status flow, mobile/password validation and
synthetic-email scheme, plus a static RLS contract test. Live RLS checks are in
`supabase/tests/rls.test.sql` (paste into SQL editor with real test user ids).

## Structure

```
src/pages/                 customer pages + admin pages
src/lib/                   supabase client, cart, API wrapper, money math, validation
src/data/seed.ts           menu + business settings (single source of truth)
supabase/migrations/       schema, RLS, owner setup
supabase/seed_menu.sql     generated menu seed
supabase/functions/        register, login, create-order, owner reset/delete
docs/PAYMENTS_LATER.md     future UPI/webhook plan (not implemented)
```

## Assumptions / unfinished

See `SETUP_CHECKLIST.md`. The unverified items are tagline, logo, tax/service charge,
owner credentials, table count, menu item photos, veg markers and the price of
Mineral Water (hidden until priced). Flat `canTransition` helper is used by tests;
the admin UI currently offers all statuses directly (fine for a one-owner café).
