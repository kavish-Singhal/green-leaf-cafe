import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { corsHeaders, getBearer, json, serviceClient } from '../_shared/server.ts'

/** Owner-only: delete a customer's data on request (profile, orders, auth user). */
serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const token = getBearer(req)
    if (!token) return json({ error: 'Not logged in' }, 401)
    const admin = serviceClient()
    const { data: auth } = await admin.auth.getUser(token)
    if (!auth.user) return json({ error: 'Invalid session' }, 401)
    const { data: owner } = await admin.from('owners').select('user_id').eq('user_id', auth.user.id).maybeSingle()
    if (!owner) return json({ error: 'Owner only' }, 403)

    const body = await req.json()
    const userId = String(body.userId || '')
    if (!userId) return json({ error: 'userId required' }, 400)
    const { data: profile } = await admin.from('customer_profiles').select('user_id').eq('user_id', userId).maybeSingle()
    if (!profile) return json({ error: 'Customer not found' }, 404)

    await admin.from('orders').delete().eq('customer_user_id', userId)
    await admin.from('customer_profiles').delete().eq('user_id', userId)
    await admin.auth.admin.deleteUser(userId)
    return json({ ok: true })
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
