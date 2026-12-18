// Generates supabase/seed_menu.sql from src/data/seed.ts.
// Keeps a single source of truth for the menu.
import fs from 'node:fs'

let src = fs.readFileSync('src/data/seed.ts', 'utf8')
const start = src.indexOf('export const menuSeed')
let arr = src.slice(start)
arr = arr.slice(arr.indexOf('['))
arr = arr.replace(/([{,]\s*)([a-zA-Z_]+):/g, '$1"$2":').replace(/\s*\/\/[^\n]*/g, '')
const data = eval(arr)

const lines = [
  '-- Generated from src/data/seed.ts. Safe to re-run.',
  'insert into public.menu_items (category_id, name, description, price_inr, is_veg, is_visible, sort_order) values',
]
const vals = []
let cat = 0
for (const c of data) {
  cat++
  const cid = '11111111-1111-4111-8111-' + String(111111111100 + cat)
  let s = 0
  for (const it of c.items) {
    s++
    const name = it.name.replace(/'/g, "''")
    const desc = (it.description || '').replace(/'/g, "''")
    vals.push(`  ('${cid}','${name}',${it.description ? `'${desc}'` : 'null'},${it.price},null,${it.price > 0 ? 'true' : 'false'},${s})`)
  }
}
lines.push(vals.join(',\n'))
lines.push('on conflict (category_id, name) do nothing;')
fs.writeFileSync('supabase/seed_menu.sql', lines.join('\n'))
console.log(`wrote ${vals.length} items across ${cat} categories`)
