-- PASTE THIS INTO SUPABASE SQL EDITOR --

-- GREEN LEAF CAFE â€” initial schema + RLS + seed
-- Run with: supabase db push (or paste in Supabase SQL editor).
-- Safe to re-run: uses `create table if not exists` and `insert ... on conflict`.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.business_settings (
  id int primary key check (id = 1),
  name text not null,
  logo_url text,
  tagline text,
  address text,
  phone text,
  opening_hours jsonb,
  maps_link text not null,
  latitude numeric not null,
  longitude numeric not null,
  cuisine text,
  tax_percent numeric not null default 0 check (tax_percent >= 0),
  service_charge_percent numeric not null default 0 check (service_charge_percent >= 0),
  accepting_orders boolean not null default true,
  online_payments_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.owners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.owners o where o.user_id = auth.uid()
  );
$$;


create table if not exists public.customer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  mobile text not null unique check (mobile ~ '^[0-9]{10,15}$'),
  email text,
  consent_accepted_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order int not null default 0,
  is_visible boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.menu_categories(id) on delete cascade,
  name text not null,
  description text,
  price_inr numeric(10,2) not null check (price_inr >= 0),
  photo_url text,
  is_veg boolean,
  is_sold_out boolean not null default false,
  is_visible boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity,
  customer_user_id uuid not null references auth.users(id),
  table_number int check (table_number between 1 and 100),
  status text not null default 'placed' check (status in ('placed','accepted','preparing','ready','completed','cancelled')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','paid','refunded')),
  payment_method text not null default 'counter' check (payment_method in ('counter','cash_at_counter','upi_at_counter','online')),
  subtotal_inr numeric(10,2) not null,
  tax_inr numeric(10,2) not null default 0,
  service_charge_inr numeric(10,2) not null default 0,
  total_inr numeric(10,2) not null,
  note text,
  paid_at timestamptz,
  paid_marked_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id),
  item_name_snapshot text not null,
  unit_price_inr numeric(10,2) not null check (unit_price_inr >= 0),
  quantity int not null check (quantity between 1 and 99),
  line_total_inr numeric(10,2) not null,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null default 'counter',
  provider_ref text,
  amount_inr numeric(10,2) not null,
  status text not null default 'pending' check (status in ('pending','succeeded','failed','refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null,
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- Rate limit / abuse protection (used by Edge Functions; RLS = service role only)
create table if not exists public.auth_attempts (
  id bigint generated always as identity primary key,
  identifier text not null,
  action text not null,
  created_at timestamptz not null default now()
);
create index if not exists auth_attempts_lookup on public.auth_attempts(identifier, action, created_at desc);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists orders_customer_created_idx on public.orders(customer_user_id, created_at desc);
create index if not exists orders_status_created_idx on public.orders(status, created_at desc);
create index if not exists orders_created_idx on public.orders(created_at desc);
create index if not exists order_items_order_idx on public.order_items(order_id);
create index if not exists menu_items_category_idx on public.menu_items(category_id, sort_order);
create unique index if not exists menu_items_category_name_key on public.menu_items(category_id, name);
create index if not exists customer_profiles_mobile_idx on public.customer_profiles(mobile);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
drop trigger if exists touch_orders on public.orders;
create trigger touch_orders before update on public.orders for each row execute function public.touch_updated_at();
drop trigger if exists touch_menu_items on public.menu_items;
create trigger touch_menu_items before update on public.menu_items for each row execute function public.touch_updated_at();
drop trigger if exists touch_profiles on public.customer_profiles;
create trigger touch_profiles before update on public.customer_profiles for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Grants: RLS decides WHICH rows; grants allow ANY access at all.
-- Tables created in the SQL Editor are owned by postgres, so anon/authenticated
-- need explicit privileges. RLS still restricts every row below.
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to anon, authenticated;
-- Edge Functions use the service role; it still needs table privileges.
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- ---------------------------------------------------------------------------
-- RLS: enable on every table
-- ---------------------------------------------------------------------------
alter table public.business_settings enable row level security;
alter table public.owners enable row level security;
alter table public.customer_profiles enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.order_events enable row level security;
alter table public.auth_attempts enable row level security;

-- Helper policy drop to make reruns idempotent
do $$ declare r record;
begin
  for r in (select tablename, policyname from pg_policies where schemaname='public') loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Public read: menu + settings
create policy settings_public_read on public.business_settings for select using (true);
create policy settings_owner_write on public.business_settings for all using (public.is_owner()) with check (public.is_owner());
create policy categories_public_read on public.menu_categories for select using (is_visible);
create policy categories_owner_all on public.menu_categories for all using (public.is_owner()) with check (public.is_owner());
create policy items_public_read on public.menu_items for select using (is_visible and is_sold_out = false or public.is_owner());
create policy items_owner_all on public.menu_items for all using (public.is_owner()) with check (public.is_owner());

-- Owners: only the owner can read their own owner row
create policy owners_self_read on public.owners for select using (user_id = auth.uid() and public.is_owner());

-- Customers: only their own profile
create policy profiles_self_read on public.customer_profiles for select using (user_id = auth.uid());
create policy profiles_self_update on public.customer_profiles for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy profiles_owner_read on public.customer_profiles for select using (public.is_owner());

-- Orders: customers read only own; owner can read/update. Inserts via Edge Function.
create policy orders_self_read on public.orders for select using (customer_user_id = auth.uid());
create policy orders_owner_all on public.orders for all using (public.is_owner()) with check (public.is_owner());
create policy order_items_self_read on public.order_items for select using (
  exists (select 1 from public.orders o where o.id = order_id and o.customer_user_id = auth.uid())
);
create policy order_items_owner_all on public.order_items for all using (public.is_owner()) with check (public.is_owner());
create policy events_self_read on public.order_events for select using (
  exists (select 1 from public.orders o where o.id = order_id and o.customer_user_id = auth.uid())
);
create policy events_owner_all on public.order_events for all using (public.is_owner()) with check (public.is_owner());

-- Payments: owner only (no client writes; future webhook/Edge Function)
create policy payments_owner_read on public.payments for select using (public.is_owner());
create policy payments_owner_all on public.payments for all using (public.is_owner()) with check (public.is_owner());

-- Attempts: no client access at all (service role only)
create policy auth_attempts_owner_read on public.auth_attempts for select using (public.is_owner());

-- ---------------------------------------------------------------------------
-- Realtime: only orders + menu tables; RLS filters rows for the subscriber.
-- ---------------------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.menu_items;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.menu_categories;
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- Storage buckets + policies (menu photos are public, writes are owner-only).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('menu-images', 'menu-images', true, 5242880),
       ('branding', 'branding', true, 5242880)
on conflict (id) do nothing;

drop policy if exists menu_images_public_read on storage.objects;
create policy menu_images_public_read on storage.objects for select using (bucket_id = 'menu-images');
drop policy if exists menu_images_owner_write on storage.objects;
create policy menu_images_owner_write on storage.objects for all
using (bucket_id = 'menu-images' and public.is_owner())
with check (bucket_id = 'menu-images' and public.is_owner());

drop policy if exists branding_public_read on storage.objects;
create policy branding_public_read on storage.objects for select using (bucket_id = 'branding');
drop policy if exists branding_owner_write on storage.objects;
create policy branding_owner_write on storage.objects for all
using (bucket_id = 'branding' and public.is_owner())
with check (bucket_id = 'branding' and public.is_owner());

-- ---------------------------------------------------------------------------
-- Seed: business settings
-- ---------------------------------------------------------------------------
insert into public.business_settings (
  id, name, tagline, address, phone, opening_hours, maps_link, latitude, longitude,
  cuisine, tax_percent, service_charge_percent, accepting_orders, online_payments_enabled
) values (
  1,
  'GREEN LEAF CAFE AND RESTAURANT',
  '',
  'Gate no. 9, Landmark City Rd, Kunadi, Electricity Board Area, Kota, Rajasthan 324008',
  '098875 91295',
  '{"monday":"11:30 AM - 9:30 PM","tuesday":"11:30 AM - 9:30 PM","wednesday":"11:30 AM - 9:30 PM","thursday":"11:30 AM - 9:30 PM","friday":"11:30 AM - 9:30 PM","saturday":"11:30 AM - 9:30 PM","sunday":"11:30 AM - 9:30 PM"}'::jsonb,
  'https://www.google.com/maps/place/GREEN+LEAF+CAFE+AND+RESTAURANT/@25.2004759,75.8278613,17z/data=!4m15!1m8!3m7!1s0x396f9b3d30c55639:0x9def4914207cd2ec!2sGREEN+LEAF+CAFE+AND+RESTAURANT!8m2!3d25.2004759!4d75.8278613!10e9!16s%2Fg%2F11xchdrd2y!3m5!1s0x396f9b3d30c55639:0x9def4914207cd2ec!8m2!3d25.2004759!4d75.8278613!16s%2Fg%2F11xchdrd2y',
  25.2004759, 75.8278613,
  'Multi-cuisine (pure veg): North Indian, Chinese, Italian, Fast Food, Desserts & Beverages',
  0, 0, true, false
) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Seed: menu categories + items (from the user's Menu/menu.txt)
-- Duplicates in the source were removed. Prices as parsed from the source.
-- ---------------------------------------------------------------------------
insert into public.menu_categories (id, name, sort_order, is_visible) values
  ('11111111-1111-4111-8111-111111111101','Sandwiches',10,true),
  ('11111111-1111-4111-8111-111111111102','Pizzas',20,true),
  ('11111111-1111-4111-8111-111111111103','Starters & Snacks',30,true),
  ('11111111-1111-4111-8111-111111111104','North Indian',40,true),
  ('11111111-1111-4111-8111-111111111105','Pasta',50,true),
  ('11111111-1111-4111-8111-111111111106','Momos',60,true),
  ('11111111-1111-4111-8111-111111111107','Breads & Rotis',70,true),
  ('11111111-1111-4111-8111-111111111108','Sizzlers',80,true),
  ('11111111-1111-4111-8111-111111111109','Soups',90,true),
  ('11111111-1111-4111-8111-111111111110','Noodles',100,true),
  ('11111111-1111-4111-8111-111111111111','Burgers',110,true),
  ('11111111-1111-4111-8111-111111111112','Shakes',120,true),
  ('11111111-1111-4111-8111-111111111113','Rice & Biryani',130,true),
  ('11111111-1111-4111-8111-111111111114','Maggie',140,true),
  ('11111111-1111-4111-8111-111111111115','Daal',150,true),
  ('11111111-1111-4111-8111-111111111116','Salads',160,true),
  ('11111111-1111-4111-8111-111111111117','Tikkas',170,true),
  ('11111111-1111-4111-8111-111111111118','Beverages',180,true),
  ('11111111-1111-4111-8111-111111111119','Papad',190,true),
  ('11111111-1111-4111-8111-111111111120','Ice Cream',200,true),
  ('11111111-1111-4111-8111-111111111121','Rayta',210,true)
on conflict (id) do nothing;

-- Menu items are inserted by supabase/seed_menu.sql (generated from src/data/seed.ts).
-- Apply 0001_initial.sql first, then seed_menu.sql.


-- Generated from src/data/seed.ts. Safe to re-run.
insert into public.menu_items (category_id, name, description, price_inr, is_veg, is_visible, sort_order) values
  ('11111111-1111-4111-8111-111111111101','Veg Sandwich',null,70,null,true,1),
  ('11111111-1111-4111-8111-111111111101','Tandoori Sandwich',null,90,null,true,2),
  ('11111111-1111-4111-8111-111111111101','Club Sandwich',null,100,null,true,3),
  ('11111111-1111-4111-8111-111111111101','Bombay Sandwich',null,80,null,true,4),
  ('11111111-1111-4111-8111-111111111101','Makhani Masala Sandwich',null,110,null,true,5),
  ('11111111-1111-4111-8111-111111111101','Paneer Tikka Sandwich',null,120,null,true,6),
  ('11111111-1111-4111-8111-111111111101','Garlic Bread',null,70,null,true,7),
  ('11111111-1111-4111-8111-111111111101','Veg Cheese Grilled Sandwich',null,90,null,true,8),
  ('11111111-1111-4111-8111-111111111102','Veg Pizza',null,160,null,true,1),
  ('11111111-1111-4111-8111-111111111102','Onion Capsicum Pizza',null,160,null,true,2),
  ('11111111-1111-4111-8111-111111111102','Mushroom Onion Tomato',null,180,null,true,3),
  ('11111111-1111-4111-8111-111111111102','Italian Pizza',null,220,null,true,4),
  ('11111111-1111-4111-8111-111111111102','Paneer Tikka Pizza',null,220,null,true,5),
  ('11111111-1111-4111-8111-111111111102','Olive Tomato Basil Buscheto',null,150,null,true,6),
  ('11111111-1111-4111-8111-111111111102','Cheese Burst Pizza',null,130,null,true,7),
  ('11111111-1111-4111-8111-111111111103','Chilli Paneer Dry/Gravy',null,150,null,true,1),
  ('11111111-1111-4111-8111-111111111103','Crispy Chilli Potato',null,100,null,true,2),
  ('11111111-1111-4111-8111-111111111103','Honey Chilli Potato',null,120,null,true,3),
  ('11111111-1111-4111-8111-111111111103','Paneer 65',null,150,null,true,4),
  ('11111111-1111-4111-8111-111111111103','Dragon Paneer',null,160,null,true,5),
  ('11111111-1111-4111-8111-111111111103','Crispy Chilli Mushroom',null,150,null,true,6),
  ('11111111-1111-4111-8111-111111111103','Gobi Manchurian',null,100,null,true,7),
  ('11111111-1111-4111-8111-111111111103','Brunt Garlic Chilli Paneer',null,150,null,true,8),
  ('11111111-1111-4111-8111-111111111103','Crispy Cheese Corn Ball',null,180,null,true,9),
  ('11111111-1111-4111-8111-111111111103','Paneer Pakoda',null,120,null,true,10),
  ('11111111-1111-4111-8111-111111111103','Veg Pakoda',null,80,null,true,11),
  ('11111111-1111-4111-8111-111111111103','Hara Bhara Kabab',null,80,null,true,12),
  ('11111111-1111-4111-8111-111111111103','Vist Roll',null,100,null,true,13),
  ('11111111-1111-4111-8111-111111111103','Crispy Chilli Baby Corn',null,150,null,true,14),
  ('11111111-1111-4111-8111-111111111103','French Fries',null,80,null,true,15),
  ('11111111-1111-4111-8111-111111111103','Peri Peri French Fries',null,100,null,true,16),
  ('11111111-1111-4111-8111-111111111103','Amritsari French Fries',null,120,null,true,17),
  ('11111111-1111-4111-8111-111111111104','Paneer Lababdar',null,220,null,true,1),
  ('11111111-1111-4111-8111-111111111104','Paneer Butter Masala',null,230,null,true,2),
  ('11111111-1111-4111-8111-111111111104','Kadai Paneer',null,240,null,true,3),
  ('11111111-1111-4111-8111-111111111104','Handi Paneer',null,220,null,true,4),
  ('11111111-1111-4111-8111-111111111104','Shahi Paneer',null,220,null,true,5),
  ('11111111-1111-4111-8111-111111111104','Malai Kofta',null,230,null,true,6),
  ('11111111-1111-4111-8111-111111111104','Kaju Kari',null,320,null,true,7),
  ('11111111-1111-4111-8111-111111111104','Kaju Masala',null,320,null,true,8),
  ('11111111-1111-4111-8111-111111111104','Mix Veg',null,160,null,true,9),
  ('11111111-1111-4111-8111-111111111104','Chana Masala',null,150,null,true,10),
  ('11111111-1111-4111-8111-111111111104','Sev Tamatar',null,80,null,true,11),
  ('11111111-1111-4111-8111-111111111104','Sev Bhaji',null,150,null,true,12),
  ('11111111-1111-4111-8111-111111111105','Penne Arabiata Red Sauce Pasta',null,170,null,true,1),
  ('11111111-1111-4111-8111-111111111105','Penne Alfredo White Sauce Pasta',null,200,null,true,2),
  ('11111111-1111-4111-8111-111111111105','Penne Orange Red Pasta',null,200,null,true,3),
  ('11111111-1111-4111-8111-111111111105','Sphegetti Olive Tomato Cheese Pasta',null,180,null,true,4),
  ('11111111-1111-4111-8111-111111111105','Pasta In Cream Macroni With Mushroom',null,200,null,true,5),
  ('11111111-1111-4111-8111-111111111105','Dual Cheese Baked Pasta',null,280,null,true,6),
  ('11111111-1111-4111-8111-111111111105','Baked Veg Garlic Toast',null,220,null,true,7),
  ('11111111-1111-4111-8111-111111111106','Steam Momos',null,60,null,true,1),
  ('11111111-1111-4111-8111-111111111106','Fried Momos',null,80,null,true,2),
  ('11111111-1111-4111-8111-111111111106','Kurkure Momos',null,100,null,true,3),
  ('11111111-1111-4111-8111-111111111106','Tandoori Momos',null,120,null,true,4),
  ('11111111-1111-4111-8111-111111111106','Afghani Malai Momos',null,120,null,true,5),
  ('11111111-1111-4111-8111-111111111106','Chinese Gravy Momos',null,110,null,true,6),
  ('11111111-1111-4111-8111-111111111107','Tandoori Lachha Paratha',null,40,null,true,1),
  ('11111111-1111-4111-8111-111111111107','Tandoori Aalu Paratha',null,60,null,true,2),
  ('11111111-1111-4111-8111-111111111107','Tandoori Paneer Paratha',null,80,null,true,3),
  ('11111111-1111-4111-8111-111111111107','Tava Roti',null,10,null,true,4),
  ('11111111-1111-4111-8111-111111111107','Tava Roti Butter',null,15,null,true,5),
  ('11111111-1111-4111-8111-111111111107','Tandoori Roti',null,14,null,true,6),
  ('11111111-1111-4111-8111-111111111107','Tandoori Roti Butter',null,20,null,true,7),
  ('11111111-1111-4111-8111-111111111107','Tava Lachha Paratha',null,40,null,true,8),
  ('11111111-1111-4111-8111-111111111107','Missi Roti',null,25,null,true,9),
  ('11111111-1111-4111-8111-111111111107','Butter Naan',null,40,null,true,10),
  ('11111111-1111-4111-8111-111111111107','Garlic Naan',null,60,null,true,11),
  ('11111111-1111-4111-8111-111111111107','Stuffed Naan',null,80,null,true,12),
  ('11111111-1111-4111-8111-111111111107','Khasta',null,50,null,true,13),
  ('11111111-1111-4111-8111-111111111108','China Town Sizzler',null,250,null,true,1),
  ('11111111-1111-4111-8111-111111111108','Great Punjabi Paneer Sizzler',null,300,null,true,2),
  ('11111111-1111-4111-8111-111111111108','Green Leaf Cafe Special Sizzler',null,350,null,true,3),
  ('11111111-1111-4111-8111-111111111108','Cottage Cheese Peri Peri With Spaghetti Sizzler',null,320,null,true,4),
  ('11111111-1111-4111-8111-111111111109','Tomato Soup',null,80,null,true,1),
  ('11111111-1111-4111-8111-111111111109','Hot N Sour Soup',null,80,null,true,2),
  ('11111111-1111-4111-8111-111111111109','Veg Manchow Soup',null,80,null,true,3),
  ('11111111-1111-4111-8111-111111111109','Creamy Mushroom Soup',null,110,null,true,4),
  ('11111111-1111-4111-8111-111111111109','Sweet Corn Soup',null,80,null,true,5),
  ('11111111-1111-4111-8111-111111111109','Tomato Sweet Corn Soup',null,80,null,true,6),
  ('11111111-1111-4111-8111-111111111109','Tomato Paneer Soup',null,110,null,true,7),
  ('11111111-1111-4111-8111-111111111109','Lemon Coriander Soup',null,80,null,true,8),
  ('11111111-1111-4111-8111-111111111110','Veg Chowmein',null,80,null,true,1),
  ('11111111-1111-4111-8111-111111111110','Schezwan Noodles',null,90,null,true,2),
  ('11111111-1111-4111-8111-111111111110','Hakka Noodles',null,80,null,true,3),
  ('11111111-1111-4111-8111-111111111110','Chilli Garlic Noodles',null,130,null,true,4),
  ('11111111-1111-4111-8111-111111111110','Mushroom Baby Corn Noodles',null,150,null,true,5),
  ('11111111-1111-4111-8111-111111111110','Paneer Noodles',null,150,null,true,6),
  ('11111111-1111-4111-8111-111111111111','Veg Burger',null,60,null,true,1),
  ('11111111-1111-4111-8111-111111111111','Jumbo Burger',null,110,null,true,2),
  ('11111111-1111-4111-8111-111111111111','Cheese Ball Burger',null,110,null,true,3),
  ('11111111-1111-4111-8111-111111111111','Chilli Paneer Burger',null,110,null,true,4),
  ('11111111-1111-4111-8111-111111111111','Cheese Burger',null,80,null,true,5),
  ('11111111-1111-4111-8111-111111111112','Vanilla Shake',null,80,null,true,1),
  ('11111111-1111-4111-8111-111111111112','Vanilla Shake With Ice Cream',null,100,null,true,2),
  ('11111111-1111-4111-8111-111111111112','Chocolate Shake',null,80,null,true,3),
  ('11111111-1111-4111-8111-111111111112','Chocolate Shake With Ice Cream',null,100,null,true,4),
  ('11111111-1111-4111-8111-111111111112','Strawberry Shake',null,80,null,true,5),
  ('11111111-1111-4111-8111-111111111112','Strawberry Shake With Ice Cream',null,100,null,true,6),
  ('11111111-1111-4111-8111-111111111112','Banana Shake',null,80,null,true,7),
  ('11111111-1111-4111-8111-111111111112','Banana Shake With Ice Cream',null,100,null,true,8),
  ('11111111-1111-4111-8111-111111111112','Sitafal Shake',null,120,null,true,9),
  ('11111111-1111-4111-8111-111111111112','Kesar Pista Shake',null,140,null,true,10),
  ('11111111-1111-4111-8111-111111111112','Kesar Pista Shake With Ice Cream',null,160,null,true,11),
  ('11111111-1111-4111-8111-111111111112','Butterscotch Shake',null,110,null,true,12),
  ('11111111-1111-4111-8111-111111111112','Butterscotch Shake With Ice Cream',null,130,null,true,13),
  ('11111111-1111-4111-8111-111111111112','Oreo Shake',null,80,null,true,14),
  ('11111111-1111-4111-8111-111111111112','Kit Kat Shake',null,80,null,true,15),
  ('11111111-1111-4111-8111-111111111113','Jeera Rice',null,80,null,true,1),
  ('11111111-1111-4111-8111-111111111113','Matar Pulav',null,100,null,true,2),
  ('11111111-1111-4111-8111-111111111113','Veg Pulav',null,110,null,true,3),
  ('11111111-1111-4111-8111-111111111113','Veg Biryani',null,150,null,true,4),
  ('11111111-1111-4111-8111-111111111113','Hydrabadi Biryani',null,160,null,true,5),
  ('11111111-1111-4111-8111-111111111113','Schezwan Fried Rice',null,110,null,true,6),
  ('11111111-1111-4111-8111-111111111113','Mushroom Onion Fried Rice',null,130,null,true,7),
  ('11111111-1111-4111-8111-111111111114','Veg Masala Maggie',null,50,null,true,1),
  ('11111111-1111-4111-8111-111111111114','Tandoori Maggie',null,80,null,true,2),
  ('11111111-1111-4111-8111-111111111114','Cheese Maggie',null,80,null,true,3),
  ('11111111-1111-4111-8111-111111111114','Paneer Maggie',null,80,null,true,4),
  ('11111111-1111-4111-8111-111111111114','Chinese Maggie',null,100,null,true,5),
  ('11111111-1111-4111-8111-111111111115','Daal Fry',null,140,null,true,1),
  ('11111111-1111-4111-8111-111111111115','Daal Tadka',null,160,null,true,2),
  ('11111111-1111-4111-8111-111111111115','Daal Makhani',null,200,null,true,3),
  ('11111111-1111-4111-8111-111111111115','Dhaba Dal',null,200,null,true,4),
  ('11111111-1111-4111-8111-111111111116','Green Salad',null,60,null,true,1),
  ('11111111-1111-4111-8111-111111111116','Onion Salad',null,50,null,true,2),
  ('11111111-1111-4111-8111-111111111116','Kachumber Salad',null,70,null,true,3),
  ('11111111-1111-4111-8111-111111111116','Russiun Salad',null,140,null,true,4),
  ('11111111-1111-4111-8111-111111111117','Paneer Tikka',null,250,null,true,1),
  ('11111111-1111-4111-8111-111111111117','Malai Tikka',null,250,null,true,2),
  ('11111111-1111-4111-8111-111111111117','Afghani Paneer Tikka',null,250,null,true,3),
  ('11111111-1111-4111-8111-111111111117','Soya Chaap Masala Tikka',null,200,null,true,4),
  ('11111111-1111-4111-8111-111111111117','Malai Chaap',null,200,null,true,5),
  ('11111111-1111-4111-8111-111111111118','Chai',null,20,null,true,1),
  ('11111111-1111-4111-8111-111111111118','Masala Chai',null,20,null,true,2),
  ('11111111-1111-4111-8111-111111111118','Hot Coffee',null,30,null,true,3),
  ('11111111-1111-4111-8111-111111111118','Cold Coffee',null,50,null,true,4),
  ('11111111-1111-4111-8111-111111111118','Cold Coffee With Ice Cream',null,70,null,true,5),
  ('11111111-1111-4111-8111-111111111118','Mineral Water','Price TO CONFIRM',0,null,false,6),
  ('11111111-1111-4111-8111-111111111118','Cold Drink',null,130,null,true,7),
  ('11111111-1111-4111-8111-111111111118','Jaljeera',null,130,null,true,8),
  ('11111111-1111-4111-8111-111111111118','Lime Water',null,130,null,true,9),
  ('11111111-1111-4111-8111-111111111118','Lime Soda',null,130,null,true,10),
  ('11111111-1111-4111-8111-111111111118','Butter Milk',null,130,null,true,11),
  ('11111111-1111-4111-8111-111111111118','Lassi',null,160,null,true,12),
  ('11111111-1111-4111-8111-111111111118','Vergin Mojito',null,180,null,true,13),
  ('11111111-1111-4111-8111-111111111118','Blue Lagoon',null,100,null,true,14),
  ('11111111-1111-4111-8111-111111111118','Pinacolada',null,100,null,true,15),
  ('11111111-1111-4111-8111-111111111119','Papad Rosted',null,130,null,true,1),
  ('11111111-1111-4111-8111-111111111119','Papad Fried',null,140,null,true,2),
  ('11111111-1111-4111-8111-111111111119','Masala Papad Rosted',null,150,null,true,3),
  ('11111111-1111-4111-8111-111111111119','Masala Papad Fried',null,160,null,true,4),
  ('11111111-1111-4111-8111-111111111120','Chocolate',null,80,null,true,1),
  ('11111111-1111-4111-8111-111111111120','Keasr Pista',null,100,null,true,2),
  ('11111111-1111-4111-8111-111111111120','American Nuts',null,100,null,true,3),
  ('11111111-1111-4111-8111-111111111120','Strawberry',null,60,null,true,4),
  ('11111111-1111-4111-8111-111111111120','Vanilla',null,60,null,true,5),
  ('11111111-1111-4111-8111-111111111120','Butterscotch',null,80,null,true,6),
  ('11111111-1111-4111-8111-111111111120','Matka Kulfi',null,50,null,true,7),
  ('11111111-1111-4111-8111-111111111121','Bundi Rayta',null,60,null,true,1),
  ('11111111-1111-4111-8111-111111111121','Veg Rayta',null,60,null,true,2),
  ('11111111-1111-4111-8111-111111111121','Pineapple Rayta',null,100,null,true,3),
  ('11111111-1111-4111-8111-111111111121','Fruit Rayta',null,140,null,true,4),
  ('11111111-1111-4111-8111-111111111121','Fries Momos',null,100,null,true,5)
on conflict (category_id, name) do nothing;
