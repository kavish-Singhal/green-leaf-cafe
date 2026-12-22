# Google Sheet → cafe menu

The menu can be edited in a Google Sheet. Every sync writes straight to
Supabase, and the public menu updates live (realtime is already enabled).

What the owner gets:

- Edit **category, dish, price, description, photo link, veg marker, sold out,
  visible, sort order** in a normal spreadsheet.
- The customer menu shows a **dish popup**: tap a dish's photo or name and a
  card slides up with the picture, the full description, price, veg/non-veg
  marker and Add to cart.
- Descriptions and photos can also be edited by hand in **Admin → Menu**.

```
Google Sheet ──(CSV link or Apps Script push)──▶ sync-menu Edge Function
                                                        │  validates + parses
                                                        ▼
                                     public.sync_menu(...)  (one transaction)
                                                        │
                                                        ▼
                                    menu_categories + menu_items (Supabase)
                                                        │  realtime
                                                        ▼
                                              public menu + dish popup
```

Orders still calculate prices from Supabase only (`create-order`), never from
the browser and never from the Sheet.

---

## One-time setup (existing live project)

You need the Supabase project `fyfyovuwuxufhbpqnhtm` and owner access to `/admin`.

### 1. Run the new SQL

Supabase Dashboard → **SQL Editor** → New query → paste and run:

1. `supabase/migrations/0003_menu_sheet_sync.sql`
   - creates `menu_sync_config`, `menu_sync_log`
   - creates the `sync_menu(...)` function (service role only)
2. `supabase/update_menu_descriptions.sql`
   - fills the dish descriptions that are still empty
   - never overwrites a description the owner has already written

(Or with the CLI: `npx supabase db push`.) On a brand-new project the whole
schema can be pasted at once from `docs/PASTE_THIS_SQL.sql`.

### 2. Deploy the `sync-menu` function and set the secret

```bash
npx supabase functions deploy sync-menu
npx supabase secrets set MENU_SYNC_SECRET=<make-up-a-long-random-string>
```

`supabase/config.toml` already sets `verify_jwt = false` for `sync-menu` so
Google Apps Script can call it with the secret header. If you deploy without
that config file, add the flag yourself: `npx supabase functions deploy sync-menu --no-verify-jwt`.

Make the secret long and random (for example `openssl rand -hex 24`). It lives
in exactly two places: the Supabase secret above, and the Apps Script property
in step 6. Never put the service-role key in the Sheet or in Apps Script.

### 3. Create the Google Sheet

1. Create a new Google Sheet, for example **Green Leaf Cafe — Menu**.
2. **File → Import → Upload** → choose `docs/menu-sheet-template.csv`
   → *Replace spreadsheet*.
3. Rename the tab to **Menu** (bottom-left tab name).
4. Row 1 must stay the header row:

   | Category | Item | Price | Description | Photo URL | Veg | Sold out | Visible | Sort order |
   |---|---|---|---|---|---|---|---|---|
   | Sandwiches | Veg Sandwich | 70 | Classic toasted sandwich with fresh vegetables and green chutney. | | yes | no | yes | 10 |

The template already has all 21 categories, 145 dishes and starter descriptions.
`Mineral Water` has a blank/0 price so it stays hidden until priced.

### 4. Publish the tab as CSV (used by Sync now / cron)

**File → Share → Publish to web** → Link: choose tab **Menu** → format
**Comma-separated values (.csv)** → **Publish** → copy the link.

It looks like:

```
https://docs.google.com/spreadsheets/d/e/2PACX-.../pub?gid=0&single=true&output=csv
```

If the whole Sheet is shared as "Anyone with the link → Viewer" instead, you
can also use
`https://docs.google.com/spreadsheets/d/<spreadsheet-id>/edit?gid=<tab-gid>`;
the function turns it into a CSV export link automatically.

### 5. Paste the link in Admin

1. Open the website and go to **`/admin`** (for example
   `https://<your-site>/admin`), log in with the owner email.
2. Click the **Menu** tab. The first card is **Menu sync (Google Sheet or local file)**.
3. Paste the CSV link into the field labelled **Published CSV link**.
4. Optional: tick **Hide dishes that are removed from the sheet** (see below).
5. Press **Save link**, then **Sync now**.

> If you do not see that card on the live site, the updated front end (and the
> SQL + function from steps 1–2) has not been deployed yet. The card exists in
> this folder's code and appears after the next deploy (`npm run deploy`, or a
> push to the connected Cloudflare/GitHub build).

Expected message: `Synced 145 rows: 0 new, 145 updated, 0 hidden, 0 new categories.`
and **Last sync: … · success**. Open the public menu: descriptions now show,
and tapping a dish opens the popup.

### 6. Automatic sync on every edit (Apps Script, free)

The CSV link is enough for manual syncs. To push edits automatically:

1. In the Sheet: **Extensions → Apps Script**. Delete the sample code and paste
   everything from `google-apps-script/menu-sync.gs`.
2. Save (💾), then **Project Settings (gear) → Script properties → Add script property**:

   | Property | Value |
   |---|---|
   | `SYNC_URL` | `https://fyfyovuwuxufhbpqnhtm.supabase.co/functions/v1/sync-menu` |
   | `SYNC_SECRET` | the same secret you set in step 2 |
   | `SYNC_TAB` | `Menu` (optional, this is the default) |

3. In the function dropdown pick **`setupMenuSync`** → **Run** → authorize the
   script with the owner Google account (Google shows its standard "unverified
   app" warning for your own script → *Advanced → Go to project → Allow*).
4. Reload the Sheet. A **Green Leaf Menu** menu appears:
   - **Sync menu now** — immediate push, shows the result or the error.
   - **Install automatic sync** — already done by `setupMenuSync`; run again to repair triggers.
   - **Remove automatic sync** — deletes the triggers.

How fast it updates:

- `onEdit` / `onChange` triggers push within ~20 seconds of an edit (debounced
  to one sync per 25 seconds).
- A 5-minute timer catches bulk pastes, imports and missed events.
- Changes appear on customers' screens as soon as the database write commits.

> Apps Script triggers only know what is in the Sheet when they fire. The owner
> can always run **Green Leaf Menu → Sync menu now** after a big paste.

---

## Option B — local file in the project folder (Excel / any spreadsheet)

No Google account needed. The menu lives in a normal spreadsheet file inside
the project:

```
green-leaf-cafe/menu/menu.csv
```

It has the same columns as the Sheet template (Category, Item, Price,
Description, Photo URL, Veg, Sold out, Visible, Sort order).

### Edit it

- Double-click `menu/menu.csv` → it opens in **Excel** (or LibreOffice,
  Google Sheets import, any text editor).
- Edit prices, descriptions, photos, flags, rows; **save**.
  - In Excel: keep the type as **CSV UTF-8 (Comma delimited) (*.csv)** when it
    asks (Excel may warn that some features are lost in CSV — that is fine).
  - Do not save it as `.xlsx`; the push reads CSV.
- Tip: if you prefer the Excel grid look in the folder, keep using
  `menu/menu.csv` directly — Excel opens and saves it in place.

### Push it to the live site — pick one way

**Way 1 — from the Admin page (works immediately, no secret, nothing to install):**

1. `/admin → Menu → Or push a CSV file from this device`.
2. Choose `menu/menu.csv` (or any CSV you saved from Excel).
3. The result, counts and any warnings appear in the sync card.
4. Customers see the change immediately; no website redeploy is needed.

This way writes straight from your logged-in owner browser into Supabase
(protected by the owner-only RLS policies), so it needs **no** Edge Function,
secret, published link or `0003` migration. It also fills in the dish
descriptions on an existing database the first time you push `menu/menu.csv`.

**Way 2 — from the terminal / double-click (needs the `sync-menu` setup above):**

1. Copy `.env.menu.example` to `.env.menu` (it is gitignored) and set
   `MENU_SYNC_SECRET` to the same secret you set on Supabase
   (`npx supabase secrets set MENU_SYNC_SECRET=...`). `MENU_SYNC_URL` is already
   filled with the project URL.
2. Then, whenever you change the file:

   ```bash
   npm run menu:push                  # pushes menu/menu.csv
   npm run menu:push -- --replace     # also hide dishes removed from the file
   npm run menu:push -- --file other.csv
   ```

   On Windows you can also double-click **`push-menu.cmd`** in the project
   folder. It shows the sync summary and waits so you can read it.

Way 1 and the Google Sheet go through the same parser and rules, and Way 2
calls the same `sync-menu` function as the Google Sheet, so the same
rules apply (blank price hides a dish, blank description/photo clears it,
`--replace` / the "Hide removed dishes" checkbox hides missing ones, nothing is
ever deleted). You do **not** need to publish a CSV link for Way 1 or Way 2;
the link is only for **Sync now** in the Admin card and for automatic pulls.
The **Hide dishes that are removed from the sheet** checkbox in the Admin card
also applies to the Way 1 upload.

> The local file is the source of truth only when you push it. Keep editing
> `menu/menu.csv` and pushing; don't mix manual Admin edits with regular pushes
> unless you expect pushed rows to overwrite those fields.

---

## Sheet columns

Header names are matched loosely: case, spaces and punctuation are ignored
(`Photo URL`, `photourl` and `Photo URL ` all work). Common aliases below also
work. Extra columns are ignored. A title row above the header is tolerated.

| Column | Required | Other accepted headers | Behaviour |
|---|---|---|---|
| **Category** | yes | Section, Category Name | Groups the dish. A new name creates a new category. |
| **Item** | yes | Dish, Name | Dish name. Matched case-insensitively inside its category. |
| **Price** | yes* | Rate, Amount, Price (INR) | Rupees. `120`, `120.50`, `₹120`, `Rs. 1,200`, `240/-` all parse. Blank or `0` → dish is **hidden** (priced later). Non-numeric → `0`, hidden, warning shown. |
| **Description** | no | Desc, Details, About | Full text shown in the dish popup. Blank clears it on next sync. Max 600 characters. |
| **Photo URL** | no | Image, Image URL, Picture | Direct `http(s)` image link. Google Drive share links are converted automatically. Blank clears the photo on next sync. |
| **Veg** | no | Veg?, Food type | `yes` / `veg` / `true` → green marker; `no` / `non-veg` / `egg` → red marker; blank → no marker. |
| **Sold out** | no | Out of stock, Sold | `yes` hides the dish from customers and blocks ordering it, without deleting anything. Blank / `no` = available. |
| **Visible** | no | Show, Display | Blank → visible when price > 0. `yes` / `no` overrides that explicitly. |
| **Sort order** | no | Order, Position | Blank → 10, 20, 30… in the row order of that category. A number sets the position (ascending). |
| **Category order** | no | Category sort | Optional. Sets the order of categories on the menu (ascending). Blank keeps the current category order. |

### Photos

- **Easiest:** put the photo in Google Drive, right-click → **Share → Anyone
  with the link → Viewer**, then paste the normal Drive link into **Photo URL**.
  The sync turns it into `https://drive.google.com/thumbnail?id=...&sz=w1000`.
- Or upload a photo once in **Admin → Menu → Photo** (it is compressed to WebP
  and stored in Supabase Storage). Open the item in Admin, copy the
  `menu-images/...` public URL and paste it into the **Photo URL** cell so the
  next sync keeps it.
- The Sheet is the source of truth: a blank **Photo URL** cell clears photos
  uploaded from Admin on the next sync.

### Renaming dishes

Renaming a dish in the Sheet is treated as a **new dish** (the old name is no
longer in the sheet). With *Hide dishes that are removed from the sheet* off,
the old dish stays on the menu; hide or delete it in Admin. With it on, the old
dish is hidden automatically and old orders keep working.

---

## How sync behaves

- **Match:** category by trimmed name (case-insensitive); dish by category +
  trimmed name (case-insensitive). Updates happen in place, so past orders keep
  their item links.
- **Overwrite:** price, description, photo, veg marker, sold out, visible and
  sort order come from the Sheet. Blank optional cells clear those fields.
- **Hide missing** (Admin checkbox): visible dishes that are not in the Sheet
  are set to `is_visible = false`. Nothing is ever deleted.
- **Duplicates:** the same Category + Item twice → the later row wins, a
  warning is returned.
- **Bad rows:** missing Category or Item → skipped with a warning. Everything
  else in the same sync still applies.
- **Limits:** 2,000 rows per sync, description 600 chars, names 120/160 chars.
- **Log:** the latest 200 syncs are kept in `menu_sync_log` (owner-only).
  The Admin panel shows the last status, message and warnings.

### If the owner edits in Admin instead

Admin edits to price, description, photo, veg, sold out, visible and sort order
work immediately, **but the next Sheet sync (manual or automatic) overwrites
those fields for every dish present in the Sheet.** Pick one place to edit
descriptions/prices: the Sheet once it is connected.

---

## Security

- `sync-menu` accepts either an **owner JWT** (the Sync now button in Admin) or
  the `x-sync-secret` header matching the `MENU_SYNC_SECRET` function secret
  (Apps Script / cron). Anyone else gets `401`.
- The `sync_menu` database function is `security definer`; execute is revoked
  from `anon` and `authenticated` and granted only to `service_role`.
- `menu_sync_config` is owner-only via RLS; `menu_sync_log` is owner read-only.
  Anonymous visitors get nothing.
- The published CSV link is read-only and contains only menu content that is
  public anyway. The secret must never be committed to the repo, the Sheet, or
  shared in chat.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Admin → Menu has no sync card / no description textarea | The updated front end is not live yet. Deploy it (`npm run deploy`, or push to GitHub so Cloudflare rebuilds). |
| Upload says `... is an Excel .xlsx file` | In Excel use **File → Save As → CSV UTF-8 (Comma delimited) (*.csv)** and upload that file (or run `npm run menu:push`). |
| `npm run menu:push` says `Missing MENU_SYNC_SECRET` | Copy `.env.menu.example` to `.env.menu` and fill in the secret. |
| `Sync tables are missing. Run … 0003_menu_sheet_sync.sql` | Run the migration in the Supabase SQL Editor. |
| `Not authorised` / HTTP 401 | `SYNC_SECRET` in Apps Script differs from `MENU_SYNC_SECRET`, or the function was deployed without `verify_jwt = false`. Redeploy: `npx supabase functions deploy sync-menu`. |
| `The link returned a web page instead of CSV` | The Sheet/tab is not published as CSV, or it is not accessible to anyone with the link. Redo step 4 (publish the **Menu** tab specifically). |
| `Could not download the sheet CSV (HTTP 404/403)` | Wrong link, tab was renamed/deleted, or publish was turned off. Republish and save the new link. |
| `Header row not found` | The first 8 rows must contain headers named Category, Item and Price. |
| `No menu rows found` | Check `SYNC_TAB` points at the right tab, and data is below row 1. |
| Apps Script: `Set SYNC_URL and SYNC_SECRET …` | Add both in Project Settings → Script properties (exact names). |
| A dish is missing from the customer menu | Price is blank/0, Sold out = yes, Visible = no, or its category is hidden in Admin. |
| A dish shows without description/photo | The cell is blank (sync cleared it), or the photo link is not a direct image / Drive file is not shared "Anyone with the link". |
| Photo added in Admin disappears after sync | Paste the photo URL into the Sheet's Photo URL column, or leave Photo URL populated. |
| No automatic push | Open the Sheet → Green Leaf Menu → Install automatic sync (re-run `setupMenuSync`), then **Sync menu now** to test. |
| Publish link stopped working after adding a tab | "Publish to web" links are per tab. Republish the Menu tab and update the link in Admin. |
