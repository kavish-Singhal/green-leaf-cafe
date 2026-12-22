// Generates supabase/seed_menu.sql and supabase/update_menu_descriptions.sql
// from src/data/seed.ts. Keeps a single source of truth for the menu.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Node 22.18+/24+ can import the TypeScript seed file directly (types are stripped),
// which avoids eval() and keeps the exact same data source as the app.
const { menuSeed: data } = await import(pathToFileURL(path.join(root, 'src/data/seed.ts')).href)
const esc = (s) => String(s).replace(/'/g, "''")

// 1) Full seed (new installs). Existing rows are untouched by on conflict.
const lines = [
  '-- Generated from src/data/seed.ts. Safe to re-run.',
  'insert into public.menu_items (category_id, name, description, price_inr, is_veg, is_visible, sort_order) values',
]
const vals = []
const descVals = []
let cat = 0
for (const c of data) {
  cat++
  const cid = '11111111-1111-4111-8111-' + String(111111111100 + cat)
  let s = 0
  for (const it of c.items) {
    s++
    const name = esc(it.name)
    const desc = it.description ? `'${esc(it.description)}'` : 'null'
    vals.push(`  ('${cid}','${name}',${desc},${it.price},null,${it.price > 0 ? 'true' : 'false'},${s})`)
    if (it.description) descVals.push(`  ('${cid}','${name}','${esc(it.description)}')`)
  }
}
lines.push(vals.join(',\n'))
lines.push('on conflict (category_id, name) do nothing;')
fs.writeFileSync(path.join(root, 'supabase/seed_menu.sql'), lines.join('\n'))

// 2) Backfill descriptions on an existing database without overwriting edits
//    the owner already made (only fills blanks / the old placeholder text).
const updateLines = [
  '-- Generated from src/data/seed.ts. Safe to re-run.',
  '-- Fills dish descriptions that are still empty (or the old placeholder).',
  '-- Never overwrites a description the owner has already written.',
  'update public.menu_items mi',
  'set description = v.description',
  'from (values',
  descVals.join(',\n'),
  ') as v(category_id, name, description)',
  'where mi.category_id = v.category_id::uuid',
  '  and mi.name = v.name',
  "  and (mi.description is null or btrim(mi.description) = '' or mi.description = 'Price TO CONFIRM');",
]
fs.writeFileSync(path.join(root, 'supabase/update_menu_descriptions.sql'), updateLines.join('\n'))

console.log(`wrote ${vals.length} items across ${cat} categories, ${descVals.length} descriptions`)
