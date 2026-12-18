-- RLS verification (run in Supabase SQL editor or local `supabase db reset`).
-- Replace the UUIDs with two real customer auth user ids and the owner id.
-- Expected: customer A sees only their own orders/profile; owner sees all.

-- select set_config('request.jwt.claim.sub', '<CUSTOMER_A_UUID>', true);
-- select count(*) from public.orders;                    -- only A's orders
-- select count(*) from public.orders where customer_user_id <> '<CUSTOMER_A_UUID>'; -- 0
-- select count(*) from public.customer_profiles;        -- 1 (own profile)
-- select count(*) from public.orders where true;        -- denied? no: RLS filters
-- select * from public.business_settings;               -- 1 (public read)
-- select * from public.payments;                        -- 0 (owner only)

-- select set_config('request.jwt.claim.sub', '<OWNER_UUID>', true);
-- select public.is_owner();                             -- true
-- select count(*) from public.orders;                   -- all orders
-- select count(*) from public.customer_profiles;        -- all customers

-- insert into public.orders (customer_user_id, subtotal_inr, total_inr)
-- values ('<CUSTOMER_A_UUID>', 100, 100);               -- should FAIL for any client (orders are created by Edge Function only)

-- Expected failures prove:
--   * a customer cannot read another customer's orders
--   * a customer cannot access admin-only tables (payments, auth_attempts)
--   * a customer cannot write orders/menu/business settings
