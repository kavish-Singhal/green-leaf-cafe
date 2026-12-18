import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { anonClient, corsHeaders, json, normalizeMobile, rateLimit, serviceClient, syntheticEmail } from '../_shared/server.ts'

/** Mobile + password login. No OTP, no SMS, no email. */
serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const body = await req.json()
    const mobile = normalizeMobile(String(body.mobile || ''))
    const password = String(body.password || '')
    if (!mobile || !password) return json({ error: 'Mobile and password required' }, 400)

    const admin = serviceClient()
    if (!(await rateLimit(admin, mobile, 'login', 10, 900))) {
      return json({ error: 'Too many attempts. Try again later.' }, 429)
    }

    const client = anonClient()
    const { data, error } = await client.auth.signInWithPassword({
      email: syntheticEmail(mobile),
      password,
    })
    if (error) return json({ error: 'Invalid mobile or password' }, 401)
    return json({ session: data.session })
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
