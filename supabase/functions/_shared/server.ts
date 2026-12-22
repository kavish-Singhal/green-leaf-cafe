// Shared helpers for Edge Functions (Deno). No npm imports except Supabase JS
// via esm.sh, so all functions stay inside the free tier.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
  })

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sync-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function serviceClient() {
  const url = Deno.env.get('SUPABASE_URL')!
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  return createClient(url, key, { auth: { persistSession: false } })
}

export function anonClient() {
  const url = Deno.env.get('SUPABASE_URL')!
  const key = Deno.env.get('SUPABASE_ANON_KEY')!
  return createClient(url, key, { auth: { persistSession: false } })
}

export function normalizeMobile(raw: string): string | null {
  let s = (raw || '').replace(/\D/g, '')
  if (s.length === 10) s = '91' + s
  if (s.length === 12 && s.startsWith('91')) return s
  return null
}

export const syntheticEmail = (mobile: string) => `${mobile}@customers.invalid`

/** Very small in-DB rate limiter: max N attempts per identifier in window. */
export async function rateLimit(
  admin: ReturnType<typeof serviceClient>,
  identifier: string,
  action: string,
  max: number,
  windowSeconds: number,
): Promise<boolean> {
  const since = new Date(Date.now() - windowSeconds * 1000).toISOString()
  const { count } = await admin
    .from('auth_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('identifier', identifier)
    .eq('action', action)
    .gte('created_at', since)
  if ((count ?? 0) >= max) return false
  await admin.from('auth_attempts').insert({ identifier, action })
  return true
}

/** Money math in integer paise, identical to src/lib/money.ts. */
export function calcTotals(
  lines: { itemId: string; quantity: number }[],
  menu: { id: string; price_inr: number }[],
  taxPercent: number,
  servicePercent: number,
) {
  const prices = new Map(menu.map((m) => [m.id, Math.round(Number(m.price_inr) * 100)]))
  let subtotal = 0
  for (const l of lines) {
    const p = prices.get(l.itemId)
    if (p === undefined) throw new Error('Item not available')
    subtotal += p * l.quantity
  }
  const tax = Math.round((subtotal * taxPercent) / 100)
  const service = Math.round((subtotal * servicePercent) / 100)
  return { subtotal, tax, service, total: subtotal + tax + service }
}

export function getBearer(req: Request): string | null {
  const h = req.headers.get('Authorization') || ''
  return h.toLowerCase().startsWith('bearer ') ? h.slice(7) : null
}
