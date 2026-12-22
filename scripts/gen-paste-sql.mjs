// Rebuilds docs/PASTE_THIS_SQL.sql = the full schema + menu seed + sheet sync,
// in the order the Supabase SQL editor should run them (fresh installs).
import fs from 'node:fs'

const parts = [
  ['-- 1/4  initial schema, RLS, storage and business settings', 'supabase/migrations/0001_initial.sql'],
  ['-- 2/4  menu seed (categories are in 0001; items are here)', 'supabase/seed_menu.sql'],
  ['-- 3/4  owner setup notes + optional keep-alive (edit the UUID first)', 'supabase/migrations/0002_owner_and_keepalive.sql'],
  ['-- 4/4  Google Sheet menu sync (new tables + sync_menu function)', 'supabase/migrations/0003_menu_sheet_sync.sql'],
]

const out = ['-- PASTE THIS INTO SUPABASE SQL EDITOR --', '-- Full fresh install. Already live? Only run 0003_menu_sheet_sync.sql and update_menu_descriptions.sql.', '']
for (const [title, file] of parts) {
  out.push(`-- ===========================================================================`, title, `-- ===========================================================================`)
  out.push(fs.readFileSync(file, 'utf8'))
  out.push('')
}
fs.writeFileSync('docs/PASTE_THIS_SQL.sql', out.join('\n'))
console.log(`wrote docs/PASTE_THIS_SQL.sql (${out.length} blocks)`)
