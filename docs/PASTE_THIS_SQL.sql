-- PASTE THIS INTO SUPABASE SQL EDITOR --
-- Full fresh install. Already live? Only run 0003_menu_sheet_sync.sql and update_menu_descriptions.sql.

-- ===========================================================================
-- 1/4  initial schema, RLS, storage and business settings
-- ===========================================================================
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


-- ===========================================================================
-- 2/4  menu seed (categories are in 0001; items are here)
-- ===========================================================================
-- Generated from src/data/seed.ts. Safe to re-run.
insert into public.menu_items (category_id, name, description, price_inr, is_veg, is_visible, sort_order) values
  ('11111111-1111-4111-8111-111111111101','Veg Sandwich','Classic toasted sandwich with fresh vegetables and green chutney.',70,null,true,1),
  ('11111111-1111-4111-8111-111111111101','Tandoori Sandwich','Toasted sandwich packed with smoky tandoori-spiced paneer and veggies.',90,null,true,2),
  ('11111111-1111-4111-8111-111111111101','Club Sandwich','Triple-decker toasted sandwich layered with paneer, vegetables and cheese.',100,null,true,3),
  ('11111111-1111-4111-8111-111111111101','Bombay Sandwich','Mumbai-style sandwich with spiced potato, onion, cucumber and chutney.',80,null,true,4),
  ('11111111-1111-4111-8111-111111111101','Makhani Masala Sandwich','Toasted sandwich loaded with rich makhani gravy and melted cheese.',110,null,true,5),
  ('11111111-1111-4111-8111-111111111101','Paneer Tikka Sandwich','Tandoori paneer tikka with onion and mint chutney in toasted bread.',120,null,true,6),
  ('11111111-1111-4111-8111-111111111101','Garlic Bread','Toasted garlic butter bread with a hint of herbs and chilli flakes.',70,null,true,7),
  ('11111111-1111-4111-8111-111111111101','Veg Cheese Grilled Sandwich','Grilled sandwich packed with vegetables and gooey melted cheese.',90,null,true,8),
  ('11111111-1111-4111-8111-111111111102','Veg Pizza','Hand-tossed base topped with tomato sauce, cheese and garden vegetables.',160,null,true,1),
  ('11111111-1111-4111-8111-111111111102','Onion Capsicum Pizza','Cheesy pizza topped with crunchy onion and capsicum rings.',160,null,true,2),
  ('11111111-1111-4111-8111-111111111102','Mushroom Onion Tomato','Pizza with sauteed mushrooms, onion and fresh tomato on a cheesy base.',180,null,true,3),
  ('11111111-1111-4111-8111-111111111102','Italian Pizza','Thin-crust pizza with olives, herbs, capsicum and mozzarella.',220,null,true,4),
  ('11111111-1111-4111-8111-111111111102','Paneer Tikka Pizza','Fusion pizza topped with tandoori paneer tikka and onions.',220,null,true,5),
  ('11111111-1111-4111-8111-111111111102','Olive Tomato Basil Buscheto','Crisp bruschetta topped with olives, tomato, basil and cheese.',150,null,true,6),
  ('11111111-1111-4111-8111-111111111102','Cheese Burst Pizza','Cheesy pizza with an extra molten cheese burst crust.',130,null,true,7),
  ('11111111-1111-4111-8111-111111111103','Chilli Paneer Dry/Gravy','Crispy paneer tossed in a spicy chilli garlic sauce, dry or with gravy.',150,null,true,1),
  ('11111111-1111-4111-8111-111111111103','Crispy Chilli Potato','Golden fried potato fingers tossed in a sweet and spicy chilli sauce.',100,null,true,2),
  ('11111111-1111-4111-8111-111111111103','Honey Chilli Potato','Crispy potato strips glazed with honey, chilli and sesame.',120,null,true,3),
  ('11111111-1111-4111-8111-111111111103','Paneer 65','South Indian style fried paneer cubes with curry leaves and spices.',150,null,true,4),
  ('11111111-1111-4111-8111-111111111103','Dragon Paneer','Spicy Indo-Chinese paneer stir fry with capsicum and spring onion.',160,null,true,5),
  ('11111111-1111-4111-8111-111111111103','Crispy Chilli Mushroom','Batter-fried mushrooms tossed in a hot garlic chilli sauce.',150,null,true,6),
  ('11111111-1111-4111-8111-111111111103','Gobi Manchurian','Crispy cauliflower florets in a tangy, spicy Manchurian sauce.',100,null,true,7),
  ('11111111-1111-4111-8111-111111111103','Brunt Garlic Chilli Paneer','Charred garlic paneer with green chilli and a smoky finish.',150,null,true,8),
  ('11111111-1111-4111-8111-111111111103','Crispy Cheese Corn Ball','Crunchy golden balls with sweet corn and melted cheese centres.',180,null,true,9),
  ('11111111-1111-4111-8111-111111111103','Paneer Pakoda','Spiced paneer fritters with a crisp gram flour coating.',120,null,true,10),
  ('11111111-1111-4111-8111-111111111103','Veg Pakoda','Assorted vegetable fritters served hot with green chutney.',80,null,true,11),
  ('11111111-1111-4111-8111-111111111103','Hara Bhara Kabab','Spinach and green pea patties with potato, pan-fried until crisp.',80,null,true,12),
  ('11111111-1111-4111-8111-111111111103','Vist Roll','Crisp spring rolls stuffed with seasoned vegetables and noodles.',100,null,true,13),
  ('11111111-1111-4111-8111-111111111103','Crispy Chilli Baby Corn','Fried baby corn tossed in a sweet and spicy chilli glaze.',150,null,true,14),
  ('11111111-1111-4111-8111-111111111103','French Fries','Classic salted potato fries, crisp outside and fluffy inside.',80,null,true,15),
  ('11111111-1111-4111-8111-111111111103','Peri Peri French Fries','Crispy fries dusted with fiery peri peri seasoning.',100,null,true,16),
  ('11111111-1111-4111-8111-111111111103','Amritsari French Fries','Fries tossed in Amritsari masala with onion and herbs.',120,null,true,17),
  ('11111111-1111-4111-8111-111111111104','Paneer Lababdar','Paneer cubes in a creamy tomato onion gravy with mild spices.',220,null,true,1),
  ('11111111-1111-4111-8111-111111111104','Paneer Butter Masala','Soft paneer in a silky butter tomato gravy, lightly sweet.',230,null,true,2),
  ('11111111-1111-4111-8111-111111111104','Kadai Paneer','Paneer cooked with capsicum, onion and freshly ground kadai masala.',240,null,true,3),
  ('11111111-1111-4111-8111-111111111104','Handi Paneer','Paneer simmered in a rich, aromatic handi-style gravy.',220,null,true,4),
  ('11111111-1111-4111-8111-111111111104','Shahi Paneer','Royal Mughlai-style paneer in a smooth cashew and cream gravy.',220,null,true,5),
  ('11111111-1111-4111-8111-111111111104','Malai Kofta','Soft paneer and potato dumplings in a creamy white gravy.',230,null,true,6),
  ('11111111-1111-4111-8111-111111111104','Kaju Kari','Cashew nuts simmered in a fragrant, mildly spiced gravy.',320,null,true,7),
  ('11111111-1111-4111-8111-111111111104','Kaju Masala','Crunchy cashews cooked in a rich onion tomato masala.',320,null,true,8),
  ('11111111-1111-4111-8111-111111111104','Mix Veg','Seasonal vegetables simmered in a home-style onion tomato gravy.',160,null,true,9),
  ('11111111-1111-4111-8111-111111111104','Chana Masala','Chickpeas cooked in a tangy, spiced tomato and onion gravy.',150,null,true,10),
  ('11111111-1111-4111-8111-111111111104','Sev Tamatar','Tangy tomato gravy topped with crunchy sev, a Rajasthani favourite.',80,null,true,11),
  ('11111111-1111-4111-8111-111111111104','Sev Bhaji','Spiced bhaji curry finished with a generous topping of sev.',150,null,true,12),
  ('11111111-1111-4111-8111-111111111105','Penne Arabiata Red Sauce Pasta','Penne in a tangy tomato sauce with garlic and chilli flakes.',170,null,true,1),
  ('11111111-1111-4111-8111-111111111105','Penne Alfredo White Sauce Pasta','Penne tossed in a creamy white sauce with herbs and cheese.',200,null,true,2),
  ('11111111-1111-4111-8111-111111111105','Penne Orange Red Pasta','Penne in a creamy tomato pink sauce with a hint of spice.',200,null,true,3),
  ('11111111-1111-4111-8111-111111111105','Sphegetti Olive Tomato Cheese Pasta','Spaghetti with olives, tomato and cheese in a light herb sauce.',180,null,true,4),
  ('11111111-1111-4111-8111-111111111105','Pasta In Cream Macroni With Mushroom','Macaroni and mushrooms in a rich, creamy white sauce.',200,null,true,5),
  ('11111111-1111-4111-8111-111111111105','Dual Cheese Baked Pasta','Pasta baked with two cheeses for a golden, gooey top.',280,null,true,6),
  ('11111111-1111-4111-8111-111111111105','Baked Veg Garlic Toast','Garlic toast baked with vegetables and melted cheese.',220,null,true,7),
  ('11111111-1111-4111-8111-111111111106','Steam Momos','Steamed dumplings with a savoury vegetable filling and spicy chutney.',60,null,true,1),
  ('11111111-1111-4111-8111-111111111106','Fried Momos','Crispy golden fried veg dumplings served with chutney.',80,null,true,2),
  ('11111111-1111-4111-8111-111111111106','Kurkure Momos','Crunchy coated momos with a soft, spiced vegetable filling.',100,null,true,3),
  ('11111111-1111-4111-8111-111111111106','Tandoori Momos','Momos marinated in tandoori spices and grilled until smoky.',120,null,true,4),
  ('11111111-1111-4111-8111-111111111106','Afghani Malai Momos','Momos in a creamy, mildly spiced Afghani malai marinade.',120,null,true,5),
  ('11111111-1111-4111-8111-111111111106','Chinese Gravy Momos','Fried momos tossed in a hot garlic Manchurian gravy.',110,null,true,6),
  ('11111111-1111-4111-8111-111111111107','Tandoori Lachha Paratha','Layered, flaky paratha baked in the tandoor.',40,null,true,1),
  ('11111111-1111-4111-8111-111111111107','Tandoori Aalu Paratha','Tandoori paratha stuffed with spiced potato.',60,null,true,2),
  ('11111111-1111-4111-8111-111111111107','Tandoori Paneer Paratha','Layered tandoori paratha filled with seasoned paneer.',80,null,true,3),
  ('11111111-1111-4111-8111-111111111107','Tava Roti','Thin whole wheat roti cooked on the tava.',10,null,true,4),
  ('11111111-1111-4111-8111-111111111107','Tava Roti Butter','Tava roti brushed with melted butter.',15,null,true,5),
  ('11111111-1111-4111-8111-111111111107','Tandoori Roti','Smoky whole wheat roti baked in the tandoor.',14,null,true,6),
  ('11111111-1111-4111-8111-111111111107','Tandoori Roti Butter','Tandoori roti topped with a generous brush of butter.',20,null,true,7),
  ('11111111-1111-4111-8111-111111111107','Tava Lachha Paratha','Crispy layered paratha made on the tava.',40,null,true,8),
  ('11111111-1111-4111-8111-111111111107','Missi Roti','Flavoured gram flour roti with carom seeds and herbs.',25,null,true,9),
  ('11111111-1111-4111-8111-111111111107','Butter Naan','Soft tandoori naan brushed with butter.',40,null,true,10),
  ('11111111-1111-4111-8111-111111111107','Garlic Naan','Tandoori naan topped with garlic and coriander.',60,null,true,11),
  ('11111111-1111-4111-8111-111111111107','Stuffed Naan','Naan stuffed with a spiced veg or paneer filling.',80,null,true,12),
  ('11111111-1111-4111-8111-111111111107','Khasta','Flaky, crisp fried bread, great for pairing with curries.',50,null,true,13),
  ('11111111-1111-4111-8111-111111111108','China Town Sizzler','Indo-Chinese noodles, vegetables and Manchurian served sizzling.',250,null,true,1),
  ('11111111-1111-4111-8111-111111111108','Great Punjabi Paneer Sizzler','Paneer tikka in rich Punjabi gravy with rice, served on a sizzler.',300,null,true,2),
  ('11111111-1111-4111-8111-111111111108','Green Leaf Cafe Special Sizzler','Our signature sizzling platter with paneer, vegetables and fries.',350,null,true,3),
  ('11111111-1111-4111-8111-111111111108','Cottage Cheese Peri Peri With Spaghetti Sizzler','Peri peri cottage cheese with herbed spaghetti on a hot plate.',320,null,true,4),
  ('11111111-1111-4111-8111-111111111109','Tomato Soup','Warm tomato soup with herbs and a hint of black pepper.',80,null,true,1),
  ('11111111-1111-4111-8111-111111111109','Hot N Sour Soup','Spicy, tangy soup with shredded vegetables and pepper.',80,null,true,2),
  ('11111111-1111-4111-8111-111111111109','Veg Manchow Soup','Chinese-style vegetable soup topped with crispy fried noodles.',80,null,true,3),
  ('11111111-1111-4111-8111-111111111109','Creamy Mushroom Soup','Smooth mushroom soup with a creamy finish and herbs.',110,null,true,4),
  ('11111111-1111-4111-8111-111111111109','Sweet Corn Soup','Mild, comforting sweet corn soup with vegetables.',80,null,true,5),
  ('11111111-1111-4111-8111-111111111109','Tomato Sweet Corn Soup','Tangy tomato soup with sweet corn kernels.',80,null,true,6),
  ('11111111-1111-4111-8111-111111111109','Tomato Paneer Soup','Tomato soup with soft paneer cubes and fresh basil.',110,null,true,7),
  ('11111111-1111-4111-8111-111111111109','Lemon Coriander Soup','Bright lemon and coriander clear soup with vegetables.',80,null,true,8),
  ('11111111-1111-4111-8111-111111111110','Veg Chowmein','Stir-fried noodles with crunchy vegetables and soy sauce.',80,null,true,1),
  ('11111111-1111-4111-8111-111111111110','Schezwan Noodles','Noodles tossed in fiery Schezwan sauce with vegetables.',90,null,true,2),
  ('11111111-1111-4111-8111-111111111110','Hakka Noodles','Classic Hakka-style noodles with julienned vegetables.',80,null,true,3),
  ('11111111-1111-4111-8111-111111111110','Chilli Garlic Noodles','Wok-tossed noodles with roasted garlic and green chilli.',130,null,true,4),
  ('11111111-1111-4111-8111-111111111110','Mushroom Baby Corn Noodles','Noodles with mushrooms, baby corn and a light garlic sauce.',150,null,true,5),
  ('11111111-1111-4111-8111-111111111110','Paneer Noodles','Stir-fried noodles with paneer cubes and vegetables.',150,null,true,6),
  ('11111111-1111-4111-8111-111111111111','Veg Burger','Crisp veg patty with lettuce, tomato and tangy sauces in a soft bun.',60,null,true,1),
  ('11111111-1111-4111-8111-111111111111','Jumbo Burger','Double-stacked veggie burger with cheese and crunchy salad.',110,null,true,2),
  ('11111111-1111-4111-8111-111111111111','Cheese Ball Burger','Burger with a molten cheese ball patty and creamy dressing.',110,null,true,3),
  ('11111111-1111-4111-8111-111111111111','Chilli Paneer Burger','Spicy chilli paneer patty with onion and chilli mayo.',110,null,true,4),
  ('11111111-1111-4111-8111-111111111111','Cheese Burger','Veg burger with an extra slice of melted cheese.',80,null,true,5),
  ('11111111-1111-4111-8111-111111111112','Vanilla Shake','Thick and creamy vanilla milkshake blended with chilled milk.',80,null,true,1),
  ('11111111-1111-4111-8111-111111111112','Vanilla Shake With Ice Cream','Vanilla milkshake topped with a scoop of vanilla ice cream.',100,null,true,2),
  ('11111111-1111-4111-8111-111111111112','Chocolate Shake','Rich chocolate milkshake blended with cocoa and milk.',80,null,true,3),
  ('11111111-1111-4111-8111-111111111112','Chocolate Shake With Ice Cream','Chocolate shake crowned with a scoop of ice cream.',100,null,true,4),
  ('11111111-1111-4111-8111-111111111112','Strawberry Shake','Sweet strawberry milkshake with a fruity finish.',80,null,true,5),
  ('11111111-1111-4111-8111-111111111112','Strawberry Shake With Ice Cream','Strawberry shake served with a scoop of ice cream.',100,null,true,6),
  ('11111111-1111-4111-8111-111111111112','Banana Shake','Smooth banana milkshake blended with chilled milk.',80,null,true,7),
  ('11111111-1111-4111-8111-111111111112','Banana Shake With Ice Cream','Banana shake topped with a scoop of ice cream.',100,null,true,8),
  ('11111111-1111-4111-8111-111111111112','Sitafal Shake','Creamy custard apple shake with its natural sweetness.',120,null,true,9),
  ('11111111-1111-4111-8111-111111111112','Kesar Pista Shake','Saffron and pistachio milkshake with a nutty aroma.',140,null,true,10),
  ('11111111-1111-4111-8111-111111111112','Kesar Pista Shake With Ice Cream','Kesar pista shake topped with a scoop of ice cream.',160,null,true,11),
  ('11111111-1111-4111-8111-111111111112','Butterscotch Shake','Caramel-like butterscotch milkshake blended thick and creamy.',110,null,true,12),
  ('11111111-1111-4111-8111-111111111112','Butterscotch Shake With Ice Cream','Butterscotch shake served with a scoop of ice cream.',130,null,true,13),
  ('11111111-1111-4111-8111-111111111112','Oreo Shake','Creamy milkshake blended with crushed Oreo cookies.',80,null,true,14),
  ('11111111-1111-4111-8111-111111111112','Kit Kat Shake','Chocolate shake loaded with crunchy Kit Kat pieces.',80,null,true,15),
  ('11111111-1111-4111-8111-111111111113','Jeera Rice','Basmati rice tempered with cumin seeds and ghee.',80,null,true,1),
  ('11111111-1111-4111-8111-111111111113','Matar Pulav','Aromatic rice cooked with green peas and whole spices.',100,null,true,2),
  ('11111111-1111-4111-8111-111111111113','Veg Pulav','Fragrant rice with mixed vegetables and mild spices.',110,null,true,3),
  ('11111111-1111-4111-8111-111111111113','Veg Biryani','Layered dum biryani with vegetables, herbs and whole spices.',150,null,true,4),
  ('11111111-1111-4111-8111-111111111113','Hydrabadi Biryani','Kacchi-style Hyderabadi veg biryani, spicy and aromatic.',160,null,true,5),
  ('11111111-1111-4111-8111-111111111113','Schezwan Fried Rice','Wok-fried rice with vegetables and spicy Schezwan sauce.',110,null,true,6),
  ('11111111-1111-4111-8111-111111111113','Mushroom Onion Fried Rice','Fried rice tossed with mushrooms, onion and spring onion.',130,null,true,7),
  ('11111111-1111-4111-8111-111111111114','Veg Masala Maggie','Classic Maggie noodles cooked with vegetables and masala.',50,null,true,1),
  ('11111111-1111-4111-8111-111111111114','Tandoori Maggie','Maggie in a smoky tandoori-style masala with vegetables.',80,null,true,2),
  ('11111111-1111-4111-8111-111111111114','Cheese Maggie','Creamy Maggie loaded with melted cheese.',80,null,true,3),
  ('11111111-1111-4111-8111-111111111114','Paneer Maggie','Masala Maggie topped with sauteed paneer cubes.',80,null,true,4),
  ('11111111-1111-4111-8111-111111111114','Chinese Maggie','Maggie cooked in an Indo-Chinese style with veggies and soy.',100,null,true,5),
  ('11111111-1111-4111-8111-111111111115','Daal Fry','Yellow dal tempered with cumin, garlic and ghee.',140,null,true,1),
  ('11111111-1111-4111-8111-111111111115','Daal Tadka','Slow-cooked dal finished with a sizzling ghee tadka.',160,null,true,2),
  ('11111111-1111-4111-8111-111111111115','Daal Makhani','Black lentils simmered slow with butter and cream.',200,null,true,3),
  ('11111111-1111-4111-8111-111111111115','Dhaba Dal','Rustic dhaba-style dal with a smoky tomato onion tadka.',200,null,true,4),
  ('11111111-1111-4111-8111-111111111116','Green Salad','Fresh cucumber, tomato, onion and seasonal greens.',60,null,true,1),
  ('11111111-1111-4111-8111-111111111116','Onion Salad','Sliced onions with lemon, salt and chaat masala.',50,null,true,2),
  ('11111111-1111-4111-8111-111111111116','Kachumber Salad','Diced cucumber, tomato and onion tossed with fresh herbs.',70,null,true,3),
  ('11111111-1111-4111-8111-111111111116','Russiun Salad','Russian-style salad with vegetables and creamy mayo dressing.',140,null,true,4),
  ('11111111-1111-4111-8111-111111111117','Paneer Tikka','Char-grilled paneer skewers marinated in spiced yoghurt.',250,null,true,1),
  ('11111111-1111-4111-8111-111111111117','Malai Tikka','Soft paneer in a creamy cardamom and cheese marinade.',250,null,true,2),
  ('11111111-1111-4111-8111-111111111117','Afghani Paneer Tikka','Mildly spiced Afghani-style paneer tikka, rich and creamy.',250,null,true,3),
  ('11111111-1111-4111-8111-111111111117','Soya Chaap Masala Tikka','Soya chaap marinated in masala and grilled in the tandoor.',200,null,true,4),
  ('11111111-1111-4111-8111-111111111117','Malai Chaap','Malai-marinated soya chaap, grilled soft and creamy.',200,null,true,5),
  ('11111111-1111-4111-8111-111111111118','Chai','Freshly brewed Indian tea with milk.',20,null,true,1),
  ('11111111-1111-4111-8111-111111111118','Masala Chai','Tea simmered with ginger, cardamom and aromatic spices.',20,null,true,2),
  ('11111111-1111-4111-8111-111111111118','Hot Coffee','Hot brewed coffee, strong and fresh.',30,null,true,3),
  ('11111111-1111-4111-8111-111111111118','Cold Coffee','Chilled milky coffee blended frothy.',50,null,true,4),
  ('11111111-1111-4111-8111-111111111118','Cold Coffee With Ice Cream','Cold coffee served with a scoop of vanilla ice cream.',70,null,true,5),
  ('11111111-1111-4111-8111-111111111118','Mineral Water','Packaged mineral water bottle.',0,null,false,6),
  ('11111111-1111-4111-8111-111111111118','Cold Drink','Chilled soft drink served cold.',130,null,true,7),
  ('11111111-1111-4111-8111-111111111118','Jaljeera','Tangy cumin and mint cooler with a salted kick.',130,null,true,8),
  ('11111111-1111-4111-8111-111111111118','Lime Water','Fresh lime juice with water and a pinch of salt or sugar.',130,null,true,9),
  ('11111111-1111-4111-8111-111111111118','Lime Soda','Fizzy soda with fresh lime juice, sweet or salted.',130,null,true,10),
  ('11111111-1111-4111-8111-111111111118','Butter Milk','Spiced chaas with curd, ginger and curry leaves.',130,null,true,11),
  ('11111111-1111-4111-8111-111111111118','Lassi','Thick, creamy sweet lassi topped with malai.',160,null,true,12),
  ('11111111-1111-4111-8111-111111111118','Vergin Mojito','Fizzy virgin mojito with mint, lime and crushed ice.',180,null,true,13),
  ('11111111-1111-4111-8111-111111111118','Blue Lagoon','Blue curacao-style mocktail with lemon and soda.',100,null,true,14),
  ('11111111-1111-4111-8111-111111111118','Pinacolada','Tropical pineapple and coconut mocktail, served chilled.',100,null,true,15),
  ('11111111-1111-4111-8111-111111111119','Papad Rosted','Roasted papad served crisp.',130,null,true,1),
  ('11111111-1111-4111-8111-111111111119','Papad Fried','Deep-fried papad, crunchy and salted.',140,null,true,2),
  ('11111111-1111-4111-8111-111111111119','Masala Papad Rosted','Roasted papad topped with onion, tomato and masala.',150,null,true,3),
  ('11111111-1111-4111-8111-111111111119','Masala Papad Fried','Fried papad loaded with chopped onion, tomato and spices.',160,null,true,4),
  ('11111111-1111-4111-8111-111111111120','Chocolate','Rich chocolate ice cream, smooth and creamy.',80,null,true,1),
  ('11111111-1111-4111-8111-111111111120','Keasr Pista','Saffron and pistachio ice cream.',100,null,true,2),
  ('11111111-1111-4111-8111-111111111120','American Nuts','Ice cream studded with crunchy nuts.',100,null,true,3),
  ('11111111-1111-4111-8111-111111111120','Strawberry','Sweet strawberry ice cream.',60,null,true,4),
  ('11111111-1111-4111-8111-111111111120','Vanilla','Classic creamy vanilla ice cream.',60,null,true,5),
  ('11111111-1111-4111-8111-111111111120','Butterscotch','Butterscotch ice cream with caramelised nutty bits.',80,null,true,6),
  ('11111111-1111-4111-8111-111111111120','Matka Kulfi','Traditional matka kulfi, dense and milky.',50,null,true,7),
  ('11111111-1111-4111-8111-111111111121','Bundi Rayta','Cool curd with softened bundi and roasted cumin.',60,null,true,1),
  ('11111111-1111-4111-8111-111111111121','Veg Rayta','Curd mixed with fresh chopped vegetables and herbs.',60,null,true,2),
  ('11111111-1111-4111-8111-111111111121','Pineapple Rayta','Sweet pineapple pieces folded into creamy curd.',100,null,true,3),
  ('11111111-1111-4111-8111-111111111121','Fruit Rayta','Mixed fruit raita with curd and a touch of sugar.',140,null,true,4),
  ('11111111-1111-4111-8111-111111111121','Fries Momos','Crispy fried momos served with chutney.',100,null,true,5)
on conflict (category_id, name) do nothing;

-- ===========================================================================
-- 3/4  owner setup notes + optional keep-alive (edit the UUID first)
-- ===========================================================================
-- Owner setup + optional Supabase cron keep-alive.
-- 1) Create the owner in Supabase Dashboard > Authentication > Users (email/password).
-- 2) Run the statement below with that user's id (from auth.users).
--    The owner is identified by this table, never by "any authenticated user".
--
-- insert into public.owners (user_id) values ('<OWNER_AUTH_USER_UUID>') on conflict do nothing;

-- Keep-alive: free Supabase projects pause after ~1 week of inactivity.
-- If you enable Supabase Cron (pg_cron) on the free plan, uncomment and run:
--
-- select cron.schedule('glc-keepalive', '*/5 * * * *', $$select 1$$);
--
-- Alternative free options documented in README: GitHub Actions cron or
-- cron-job.org pinging /keepalive.html.


-- ===========================================================================
-- 4/4  Google Sheet menu sync (new tables + sync_menu function)
-- ===========================================================================
-- Google Sheet menu sync + dish description support.
-- Run after 0001_initial.sql (and 0002). Safe to re-run.
--
-- What this adds:
--   * public.menu_sync_config  one row: published CSV link + last sync status (owner-only)
--   * public.menu_sync_log     history of syncs for troubleshooting (owner read-only)
--   * public.sync_menu(...)    atomic upsert used ONLY by the sync-menu Edge Function
--
-- Descriptions already exist on public.menu_items (column `description`);
-- this migration does not change that table's shape.

-- ---------------------------------------------------------------------------
-- Sync configuration + log
-- ---------------------------------------------------------------------------
create table if not exists public.menu_sync_config (
  id int primary key check (id = 1),
  published_csv_url text,
  hide_missing boolean not null default false,
  last_synced_at timestamptz,
  last_status text,
  last_message text,
  last_counts jsonb,
  updated_at timestamptz not null default now()
);

insert into public.menu_sync_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.menu_sync_log (
  id bigint generated always as identity primary key,
  source text not null check (source in ('apps-script', 'owner', 'csv-pull', 'api')),
  ok boolean not null,
  message text,
  counts jsonb,
  created_at timestamptz not null default now()
);

create index if not exists menu_sync_log_created_idx on public.menu_sync_log(created_at desc);

drop trigger if exists touch_menu_sync_config on public.menu_sync_config;
create trigger touch_menu_sync_config before update on public.menu_sync_config
  for each row execute function public.touch_updated_at();

-- Keep the log small on the free tier: retain the newest 200 entries.
create or replace function public.trim_menu_sync_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.menu_sync_log
  where id < coalesce((select max(id) from public.menu_sync_log), 0) - 200;
  return null;
end;
$$;

drop trigger if exists trim_menu_sync_log on public.menu_sync_log;
create trigger trim_menu_sync_log after insert on public.menu_sync_log
  for each row execute function public.trim_menu_sync_log();

-- ---------------------------------------------------------------------------
-- Case-insensitive name indexes (best effort; sync also matches in code)
-- ---------------------------------------------------------------------------
do $$
begin
  begin
    create unique index if not exists menu_items_category_name_ci_key
      on public.menu_items (category_id, lower(btrim(name)));
  exception when unique_violation then
    raise notice 'Skipped case-insensitive item index: duplicate item names exist.';
  end;
  begin
    create unique index if not exists menu_categories_name_ci_key
      on public.menu_categories (lower(btrim(name)));
  exception when unique_violation then
    raise notice 'Skipped case-insensitive category index: duplicate category names exist.';
  end;
end $$;

-- ---------------------------------------------------------------------------
-- Atomic menu sync. Called by the sync-menu Edge Function with the service
-- role. Takes the already-parsed rows from the sheet and merges them:
--   * Category matched by name (case-insensitive), created when new.
--   * Item matched by category + name (case-insensitive), created when new.
--   * description / photo / veg / sold out / visible / price / sort order
--     are overwritten from the sheet, so blank cells clear optional fields.
--   * When p_hide_missing is true, visible items that are no longer in the
--     sheet are hidden (never deleted, old orders keep their references).
-- Returns counts as jsonb.
-- ---------------------------------------------------------------------------
create or replace function public.sync_menu(p_items jsonb, p_hide_missing boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb;
  v_cat_name text;
  v_item_name text;
  v_cat_id uuid;
  v_item_id uuid;
  v_price numeric(10, 2);
  v_cat_order int;
  v_sort_order int;
  v_visible boolean;
  v_max_cat int;
  v_inserted int := 0;
  v_updated int := 0;
  v_hidden int := 0;
  v_cats_created int := 0;
  v_seen uuid[] := '{}';
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'p_items must be a JSON array';
  end if;
  if jsonb_array_length(p_items) > 2000 then
    raise exception 'Too many rows (max 2000)';
  end if;

  for r in select value from jsonb_array_elements(p_items) loop
    v_cat_name := btrim(coalesce(r ->> 'category', ''));
    v_item_name := btrim(coalesce(r ->> 'name', ''));
    if v_cat_name = '' or v_item_name = '' then
      continue;
    end if;

    v_price := round(greatest(coalesce((r ->> 'price')::numeric, 0), 0), 2);
    v_cat_order := coalesce((r ->> 'categorySortOrder')::int, 0);
    v_sort_order := coalesce((r ->> 'sortOrder')::int, 0);
    v_visible := coalesce((r ->> 'isVisible')::boolean, v_price > 0);

    select id into v_cat_id
    from public.menu_categories
    where lower(btrim(name)) = lower(v_cat_name)
    limit 1;

    if v_cat_id is null then
      select coalesce(max(sort_order), 0) + 10 into v_max_cat from public.menu_categories;
      insert into public.menu_categories (name, sort_order, is_visible)
      values (v_cat_name, case when v_cat_order > 0 then v_cat_order else v_max_cat end, true)
      returning id into v_cat_id;
      v_cats_created := v_cats_created + 1;
    elsif v_cat_order > 0 then
      update public.menu_categories
      set sort_order = v_cat_order
      where id = v_cat_id and sort_order <> v_cat_order;
    end if;

    select id into v_item_id
    from public.menu_items
    where category_id = v_cat_id and lower(btrim(name)) = lower(v_item_name)
    limit 1;

    if v_item_id is null then
      insert into public.menu_items
        (category_id, name, description, price_inr, photo_url, is_veg, is_sold_out, is_visible, sort_order)
      values (
        v_cat_id,
        v_item_name,
        nullif(btrim(coalesce(r ->> 'description', '')), ''),
        v_price,
        nullif(btrim(coalesce(r ->> 'photoUrl', '')), ''),
        (r ->> 'isVeg')::boolean,
        coalesce((r ->> 'isSoldOut')::boolean, false),
        v_visible,
        v_sort_order
      )
      returning id into v_item_id;
      v_inserted := v_inserted + 1;
    else
      update public.menu_items set
        name = v_item_name,
        description = nullif(btrim(coalesce(r ->> 'description', '')), ''),
        price_inr = v_price,
        photo_url = nullif(btrim(coalesce(r ->> 'photoUrl', '')), ''),
        is_veg = (r ->> 'isVeg')::boolean,
        is_sold_out = coalesce((r ->> 'isSoldOut')::boolean, false),
        is_visible = v_visible,
        sort_order = v_sort_order
      where id = v_item_id;
      v_updated := v_updated + 1;
    end if;

    if not (v_item_id = any(v_seen)) then
      v_seen := array_append(v_seen, v_item_id);
    end if;
  end loop;

  if p_hide_missing and coalesce(array_length(v_seen, 1), 0) > 0 then
    update public.menu_items
    set is_visible = false
    where is_visible = true and not (id = any(v_seen));
    get diagnostics v_hidden = row_count;
  end if;

  return jsonb_build_object(
    'categories_created', v_cats_created,
    'inserted', v_inserted,
    'updated', v_updated,
    'hidden', v_hidden,
    'seen', coalesce(array_length(v_seen, 1), 0)
  );
end;
$$;

-- Only the service role (Edge Functions) may call sync_menu. RLS does not apply
-- to security definer functions, so the execute grant is the access control.
revoke all on function public.sync_menu(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.sync_menu(jsonb, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- RLS + grants
-- ---------------------------------------------------------------------------
alter table public.menu_sync_config enable row level security;
alter table public.menu_sync_log enable row level security;

drop policy if exists menu_sync_config_owner on public.menu_sync_config;
create policy menu_sync_config_owner on public.menu_sync_config
  for all using (public.is_owner()) with check (public.is_owner());

drop policy if exists menu_sync_log_owner_read on public.menu_sync_log;
create policy menu_sync_log_owner_read on public.menu_sync_log
  for select using (public.is_owner());

grant select, insert, update on public.menu_sync_config to authenticated;
grant select on public.menu_sync_log to authenticated;
grant all on public.menu_sync_config, public.menu_sync_log to service_role;
grant usage, select on all sequences in schema public to service_role;

