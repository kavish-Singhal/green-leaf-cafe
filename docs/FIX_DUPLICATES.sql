-- The menu seed was run more than once, so items were inserted twice.
-- Keep one copy of each item per category and prevent future duplicates.

with ranked as (
  select id,
         row_number() over (
           partition by category_id, name
           order by created_at asc, id asc
         ) as rn
  from public.menu_items
)
delete from public.menu_items m
using ranked r
where r.id = m.id and r.rn > 1;

create unique index if not exists menu_items_category_name_key
on public.menu_items (category_id, name);

select count(*) as total_items from public.menu_items;
