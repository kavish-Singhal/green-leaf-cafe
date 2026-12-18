# Supabase setup — simple steps

Do these in order. Stop after Step 4 and send me the two values.

## Step 1 — Create the free project
1. Open https://supabase.com and sign in (GitHub is easiest).
2. Click **New project**.
3. Name: `green-leaf-cafe`.
4. Choose a password and save it somewhere safe.
5. Region: choose the closest to India (for example `ap-south-1` Mumbai, if shown).
6. Click **Create new project** and wait ~2 minutes.

## Step 2 — Turn OFF email confirmation
Open this link while logged in: https://supabase.com/dashboard/project/_/auth/providers
1. Click **Email**.
2. Make sure **Confirm email** is **OFF**.
3. Click **Save**.
If you cannot find it, skip this for now and tell me what you see — I can give you a SQL alternative.

## Step 3 — Get the two values and send them to me
Open this link while logged in: https://supabase.com/dashboard/project/_/settings/api-keys
- New projects: copy the **Publishable key** (starts with `sb_publishable_...`).
- Older projects: copy the key labelled **anon / public** (starts with `eyJ...`).
- **Project URL** is on the same page, or click the top-left **Connect** button → **API** tab. It looks like `https://abcdefgh.supabase.co`.

Paste both here in chat. This key is safe for the website; never send the **secret / service_role** key.

## Step 4 — Create the owner login
In the left menu click **Authentication**, then the **Users** tab, then **Add user**.
2. Email: use your own email, e.g. `owner@example.com`.
3. Password: choose one and remember it.
4. Click **Create user**.
5. Send me the email you used. I'll give you one SQL line to run after that.

## Step 5 — I will do these (after you send Step 3 + 4)
- Put the values into `.env`.
- Run the SQL migrations and menu seed in Supabase SQL Editor.
- Deploy the Edge Functions.
- Verify login, menu, orders and RLS.

If anything looks different on screen, just send me a screenshot or tell me what you see.
