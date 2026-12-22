# Green Leaf Cafe — mobile web app

One café, one owner, no app store. React + Vite + TypeScript + Tailwind on a
free static host; Supabase free plan for data, auth, realtime, edge functions and
image storage. **Pay at counter only** — no online payment, no SMS/OTP/email
sending, no paid maps, no other paid service.

## Current deployment (already set up)

- Supabase project: `fyfyovuwuxufhbpqnhtm` (name: green-leaf-cafe, region eu-west-1).
- Owner login email: `kavishsinghal321@gmail.com`. The password was given in chat;
  reset it in Supabase Dashboard → Authentication → Users if needed.
- 21 categories, 164 menu items.
- Edge Functions deployed: `customer-auth`, `create-order`, `delete-customer-data`,
  `sync-menu`; storage buckets, RLS, realtime and grants are live.
- Verified end to end: owner login, customer sign-in, order creation with
  server-calculated totals, customer/owner/anonymous RLS isolation, status update,
  and test-data cleanup.

## What exists

- **Public menu** at `/` (no login). Table QR links like `/?table=7`; no parameter = Takeaway.
  Categories with sticky nav, search, veg marker (only if set), sold-out state, placeholder photos.
- **Dish popup**: tapping a dish's photo or name opens a card with the photo, full
  description, price, veg marker and Add to cart.
- **Menu descriptions + Google Sheet sync**: edit the menu in a Google Sheet
  (Category, Item, Price, Description, Photo URL, Veg, Sold out, Visible, Sort order)
  and press **Sync now** in Admin, or install the free Apps Script for automatic
  sync. Full guide: `docs/GOOGLE_SHEET_MENU.md`.
- **Cart** in `localStorage`, so it survives the login step at checkout.
- **Checkout gate** at `/checkout`: login/register happens here, never before browsing.
- **Live tracking** at `/track/:id`, plus past orders at `/orders`. Customer sees only their own orders (RLS).
- **Owner panel** at `/admin`: live orders board + sound, status changes, mark paid (Cash / UPI at counter), cancel,
  menu CRUD with browser-side image compression, printable table QR codes, customers list/export/reset/delete,
  sales summary/export, business settings.
- **Privacy Notice** at `/privacy`; consent checkbox at registration with timestamp stored.

## Important security notes

- Customer sign-in is **phone-first and passwordless**: entering a registered
  mobile number signs the customer in; a new number asks for name + consent.
  **The phone number is NOT verified.** No OTP, SMS or email is ever sent.
  Supabase Auth still stores a synthetic email (`91XXXXXXXXXX@customers.invalid`)
  and an internally generated password; the customer never sees it.
  Email confirmation must be **disabled** in Supabase Auth settings.
- The owner can delete a customer's data from `/admin` (service-role Edge Function).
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
   `supabase functions deploy customer-auth`, `create-order`, `delete-customer-data`,
   `sync-menu`. Set secrets: `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY` (Supabase sets these automatically).
6. Create the owner manually: Dashboard → Authentication → Users → Add user (email + password).
   Then run, replacing the id: `insert into public.owners (user_id) values ('<UUID>');`
   (For a brand-new project, `supabase db query --file supabase/create_owner.sql --remote=<ref>`
   creates the auth user and owner row in one step — see that file for the placeholder password.)

## Deploying the front end (recommended: Cloudflare Pages — free)

The site is deployed as a Cloudflare Worker with static assets (`wrangler.jsonc`,
`npm run deploy`) from the `dist` build output. `deploy/pages/_redirects` is kept for
Cloudflare Pages if you prefer connecting the repo there: build command
`npm run build`, output `dist`, environment variables `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY`. The SPA fallback makes `/admin`, `/track/...`, etc. work on refresh.

Netlify and Vercel also work with the same build command/output.

## Google Sheet menu sync + dish descriptions

The live project already has these sync pieces applied. For a fresh Supabase project:

1. Supabase SQL Editor: run `supabase/migrations/0003_menu_sheet_sync.sql`, then
   `supabase/update_menu_descriptions.sql` (fills blank descriptions only).
2. `npx supabase functions deploy sync-menu` (uses `supabase/config.toml`:
   `verify_jwt = false` for this function) and
   `npx supabase secrets set MENU_SYNC_SECRET=<long random string>`.
3. Admin → **Menu** → **Menu sync (Google Sheet or local file)**: paste the
   published CSV link and press **Sync now**. Sheet template:
   `docs/menu-sheet-template.csv`.
4. Optional automatic push: paste `google-apps-script/menu-sync.gs` into the
   Sheet's Apps Script, set script properties `SYNC_URL` + `SYNC_SECRET`, run
   `setupMenuSync` once.

**Local file instead of Google Sheets:** edit **`menu/menu.csv`** in the project
folder with Excel (save as CSV UTF-8), then either upload it in Admin → Menu →
*Or push a CSV file from this device*, or run **`npm run menu:push`** (Windows:
double-click `push-menu.cmd`; copy `.env.menu.example` → `.env.menu` and add the
secret once). No Google account or CSV link needed for that path.

Step-by-step with screenshots-level detail, column reference, behavior and
troubleshooting: `docs/GOOGLE_SHEET_MENU.md`.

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

`npm test` runs the automated checks: server-style total calculation, order status
flow, mobile/password validation, synthetic-email scheme, the static RLS contract
and the Google Sheet parser (CSV quoting, prices, aliases, Drive photo links,
duplicates, blank-price hiding and the 164-dish template). Live RLS checks are in
`supabase/tests/rls.test.sql` (paste into SQL editor with real test user ids).

## Structure

```
src/components/DishSheet.tsx dish details popup (photo + description + add to cart)
src/pages/                 customer pages + admin pages
src/lib/                   supabase client, cart, API wrapper, money math, validation
src/lib/menuSync.ts        browser-side CSV push into Supabase (Admin upload, owner RLS)
src/data/seed.ts           menu + business settings (single source of truth)
supabase/migrations/       schema, RLS, owner setup, Google Sheet sync (0003)
supabase/seed_menu.sql     generated menu seed (includes descriptions)
supabase/update_menu_descriptions.sql  generated backfill for live databases
supabase/functions/        customer-auth, create-order, delete-customer-data, sync-menu
supabase/functions/_shared/menuSheet.ts  Google Sheet CSV parser (shared with tests)
google-apps-script/menu-sync.gs  optional automatic Sheet push (paste into Sheet)
docs/GOOGLE_SHEET_MENU.md  Google Sheet / local CSV menu setup + column reference
docs/menu-sheet-template.csv  ready-to-import Sheet template (164 dishes)
menu/menu.csv              local editable menu spreadsheet (push with npm run menu:push)
scripts/push-menu.mjs      pushes menu/menu.csv to the live site via sync-menu
push-menu.cmd              Windows double-click wrapper for the push script
docs/PAYMENTS_LATER.md     future UPI/webhook plan (not implemented)
scripts/                   generators: gen-seed, gen-sheet-csv, gen-paste-sql
```

## Assumptions / unfinished

See `SETUP_CHECKLIST.md`. The unverified items are tagline, logo, tax/service charge,
owner credentials, table count, menu item photos, veg markers and the price of
Mineral Water (hidden until priced). Flat `canTransition` helper is used by tests;
the admin UI currently offers all statuses directly (fine for a one-owner café).
