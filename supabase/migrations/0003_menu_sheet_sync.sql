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
