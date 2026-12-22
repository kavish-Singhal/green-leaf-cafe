import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { corsHeaders, getBearer, json, serviceClient } from '../_shared/server.ts'
import { normalizeRows, parseSheetCsv, parseSheetRows, toCsvExportUrl } from '../_shared/menuSheet.ts'

/**
 * Syncs the menu from a Google Sheet into menu_categories / menu_items.
 *
 * Accepted callers:
 *   1. The owner logged into /admin (Authorization: Bearer <owner JWT>).
 *   2. Google Apps Script / a cron job sending the shared secret in the
 *      `x-sync-secret` header (MENU_SYNC_SECRET Edge Function secret).
 *
 * Accepted bodies (POST, JSON):
 *   { rows: string[][] }             full sheet grid, row 1 = headers
 *   { csv: "Category,Item,..." }     CSV text
 *   { csvUrl: "https://..." }        fetch CSV from this link for this run
 *   {}                               fetch the saved published_csv_url
 *   { mode: "merge" | "replace" }    override the saved hide_missing setting
 *
 * Only the service role writes. Clients can never call sync_menu directly.
 */

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

type Admin = ReturnType<typeof serviceClient>
type Source = 'apps-script' | 'owner' | 'csv-pull'

async function logSync(admin: Admin, source: Source, ok: boolean, message: string, counts: unknown) {
  try {
    await admin.from('menu_sync_log').insert({ source, ok, message: message.slice(0, 800), counts: counts ?? null })
    await admin.from('menu_sync_config').update({
      last_status: ok ? 'ok' : 'error',
      last_message: message.slice(0, 800),
      last_counts: counts ?? null,
      ...(ok ? { last_synced_at: new Date().toISOString() } : {}),
    }).eq('id', 1)
  } catch {
    // Logging must never hide the real sync result.
  }
}

async function fetchCsv(url: string): Promise<string> {
  const clean = toCsvExportUrl(url)
  if (!/^https?:\/\//i.test(clean)) throw new Error('CSV link must start with http:// or https://')
  const res = await fetch(clean, { redirect: 'follow', headers: { 'user-agent': 'green-leaf-cafe-menu-sync' } })
  if (!res.ok) throw new Error(`Could not download the sheet CSV (HTTP ${res.status}). Check that the link is published to the web.`)
  const text = await res.text()
  const head = text.trimStart().slice(0, 200).toLowerCase()
  if (head.startsWith('<!doctype html') || head.startsWith('<html')) {
    throw new Error('The link returned a web page instead of CSV. Use File > Share > Publish to web > CSV, or allow anyone with the link to view.')
  }
  return text
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const admin = serviceClient()
  let source: Source = 'owner'
  let authorized = false

  try {
    // ---- 1. Parse request -------------------------------------------------
    const rawBody = await req.text()
    let body: Record<string, unknown> = {}
    if (rawBody.trim()) {
      try {
        const parsed = JSON.parse(rawBody)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) body = parsed as Record<string, unknown>
        else return json({ error: 'Request body must be a JSON object' }, 400)
      } catch {
        return json({ error: 'Request body is not valid JSON' }, 400)
      }
    }

    // ---- 2. Authorise: owner session OR shared sync secret ----------------
    const headerSecret = req.headers.get('x-sync-secret') || ''
    const expectedSecret = Deno.env.get('MENU_SYNC_SECRET') || ''
    if (expectedSecret && headerSecret && safeEqual(headerSecret, expectedSecret)) {
      authorized = true
      source = Array.isArray(body.rows) || typeof body.csv === 'string' ? 'apps-script' : 'csv-pull'
    } else {
      const token = getBearer(req)
      if (token) {
        const { data: auth, error: authError } = await admin.auth.getUser(token)
        if (!authError && auth.user) {
          const { data: owner } = await admin.from('owners').select('user_id').eq('user_id', auth.user.id).maybeSingle()
          if (owner) { authorized = true; source = 'owner' }
        }
      }
    }
    if (!authorized) return json({ error: 'Not authorised. Log in as the owner or send the x-sync-secret header.' }, 401)

    // ---- 3. Load saved config ---------------------------------------------
    const { data: config, error: configError } = await admin
      .from('menu_sync_config')
      .select('published_csv_url, hide_missing')
      .eq('id', 1)
      .maybeSingle()
    if (configError) {
      return json({ error: `Sync tables are missing. Run supabase/migrations/0003_menu_sheet_sync.sql first. (${configError.message})` }, 500)
    }

    // ---- 4. Get the sheet data --------------------------------------------
    let grid: string[][] | null = null
    if (Array.isArray(body.rows)) {
      grid = normalizeRows(body.rows)
    } else if (typeof body.csv === 'string') {
      grid = null
    }

    let parsed
    let sourceLabel: Source = source
    if (Array.isArray(body.rows)) {
      parsed = parseSheetRows(grid!)
    } else if (typeof body.csv === 'string') {
      parsed = parseSheetCsv(body.csv)
    } else {
      const url = (typeof body.csvUrl === 'string' && body.csvUrl.trim())
        ? body.csvUrl.trim()
        : String(config?.published_csv_url || '').trim()
      if (!url) return json({ error: 'No rows in the request and no published CSV link is saved. Paste the sheet CSV link in Admin > Menu first.' }, 400)
      const csv = await fetchCsv(url)
      parsed = parseSheetCsv(csv)
      sourceLabel = 'csv-pull'
    }

    if (parsed.items.length === 0) {
      const message = parsed.warnings.join(' ') || 'No menu rows found in the sheet.'
      await logSync(admin, sourceLabel, false, message, null)
      return json({ error: message, warnings: parsed.warnings }, 400)
    }

    // ---- 5. Decide merge vs hide-missing ----------------------------------
    const hideMissing = body.mode === 'replace'
      ? true
      : body.mode === 'merge'
        ? false
        : Boolean(config?.hide_missing)

    // ---- 6. Atomic write via the sync_menu RPC ----------------------------
    const { data: counts, error: rpcError } = await admin.rpc('sync_menu', {
      p_items: parsed.items,
      p_hide_missing: hideMissing,
    })
    if (rpcError) {
      const message = `Menu sync failed: ${rpcError.message}`
      await logSync(admin, sourceLabel, false, message, null)
      return json({ error: message }, 500)
    }

    const c = counts as Record<string, number> | null
    const summary = `Synced ${parsed.items.length} rows: ${c?.inserted ?? 0} new, ${c?.updated ?? 0} updated, ${c?.hidden ?? 0} hidden, ${c?.categories_created ?? 0} new categories.`
    await logSync(admin, sourceLabel, true, summary, c)

    return json({
      ok: true,
      source: sourceLabel,
      hideMissing,
      counts: c,
      warnings: parsed.warnings.slice(0, 40),
      warningCount: parsed.warnings.length,
      message: summary,
    })
  } catch (e) {
    const message = (e as Error).message || 'Menu sync failed'
    await logSync(admin, source, false, message, null)
    return json({ error: message }, 500)
  }
})
