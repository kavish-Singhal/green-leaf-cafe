-- GREEN LEAF CAFE — initial schema + RLS + seed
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
