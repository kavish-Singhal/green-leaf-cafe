#!/usr/bin/env node
// Pushes the local menu spreadsheet (menu/menu.csv) to the live site through
// the `sync-menu` Supabase Edge Function.
//
// Setup (once):
//   1. Copy .env.menu.example to .env.menu and paste the same secret you set
//      with: npx supabase secrets set MENU_SYNC_SECRET=...
//   2. Deploy the function once: npx supabase functions deploy sync-menu
//
// Usage:
//   npm run menu:push                      push menu/menu.csv
//   npm run menu:push -- --file other.csv  push a different CSV
//   npm run menu:push -- --replace         also hide dishes removed from the file
//   (or double-click push-menu.cmd in the project folder)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)

function fail(message) {
  console.error('\nPush failed: ' + message)
  process.exit(1)
}

function argValue(flag) {
  const i = args.indexOf(flag)
  return i >= 0 ? args[i + 1] : undefined
}

if (args.includes('--help') || args.includes('-h')) {
  console.log('Usage: node scripts/push-menu.mjs [--file <csv path>] [--replace]')
  console.log('  --file     CSV to push (default: menu/menu.csv)')
  console.log('  --replace  hide dishes that are no longer in the CSV (never deletes)')
  process.exit(0)
}

function readEnvFile(file) {
  const out = {}
  if (!fs.existsSync(file)) return out
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!m) continue
    let v = m[2].trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    out[m[1]] = v
  }
  return out
}

const menuEnv = readEnvFile(path.join(root, '.env.menu'))
const appEnv = readEnvFile(path.join(root, '.env'))

let url = (process.env.MENU_SYNC_URL || menuEnv.MENU_SYNC_URL || '').trim()
if (!url) {
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || appEnv.VITE_SUPABASE_URL || '').trim()
  if (supabaseUrl) url = supabaseUrl.replace(/\/+$/, '') + '/functions/v1/sync-menu'
}
const secret = (process.env.MENU_SYNC_SECRET || menuEnv.MENU_SYNC_SECRET || '').trim()

const filePath = path.resolve(root, argValue('--file') || 'menu/menu.csv')
const relative = path.relative(root, filePath)
if (!fs.existsSync(filePath)) fail(`File not found: ${relative}`)

const buf = fs.readFileSync(filePath)
if (buf[0] === 0x50 && buf[1] === 0x4b) {
  fail(`${relative} is an Excel .xlsx file. In Excel choose File > Save As > "CSV UTF-8 (Comma delimited) (*.csv)", then push that .csv file.`)
}
const csv = buf.toString('utf8').replace(/^\uFEFF/, '')
const nonEmptyLines = csv.split(/\r?\n/).filter((l) => l.trim() !== '').length
if (nonEmptyLines < 2) fail(`${relative} has no menu rows below the header row.`)

if (!url) {
  fail('Missing MENU_SYNC_URL. Copy .env.menu.example to .env.menu and fill it in (or set VITE_SUPABASE_URL in .env).')
}
if (!secret || secret === 'replace-with-your-secret') {
  fail('Missing MENU_SYNC_SECRET. Copy .env.menu.example to .env.menu and paste the secret you set with: npx supabase secrets set MENU_SYNC_SECRET=...')
}

const replace = args.includes('--replace')
console.log(`Pushing ${relative} (${nonEmptyLines - 1} menu rows) to ${url} ...`)

let res
try {
  res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-sync-secret': secret },
    body: JSON.stringify(replace ? { csv, mode: 'replace' } : { csv }),
    signal: AbortSignal.timeout(45000),
  })
} catch (e) {
  if (e && e.name === 'TimeoutError') fail('The request timed out. Check your internet connection and try again.')
  fail('Could not reach the sync function (' + (e?.cause?.code || e?.message || e) + '). Is sync-menu deployed? Try: npx supabase functions deploy sync-menu')
}

const text = await res.text()
let data = null
try { data = JSON.parse(text) } catch { /* not JSON */ }

if (!res.ok || !data || data.ok !== true) {
  const msg = (data && (data.error || data.message)) || `Server replied HTTP ${res.status}: ${text.slice(0, 200)}`
  if (res.status === 401) {
    fail(`${msg}\n  The secret in .env.menu must equal the MENU_SYNC_SECRET set on the Supabase project, and sync-menu must be deployed with verify_jwt = false (see supabase/config.toml).`)
  }
  fail(msg)
}

console.log('\nSynced: ' + data.message)
if (data.warningCount) {
  console.log(`\n${data.warningCount} warning(s):`)
  for (const w of data.warnings || []) console.log('  - ' + w)
}
console.log('\nDone. The public menu updates live; no website redeploy needed.')
