import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { anonClient, corsHeaders, getBearer, json, normalizeMobile, rateLimit, serviceClient, syntheticEmail } from '../_shared/server.ts'

/**
 * Customer registration WITHOUT OTP.
 * - Phone is NOT verified. We deliberately do not send SMS or email.
 * - A synthetic email (e.g. 919876543210@customers.invalid) is created in Auth
 *   so Supabase can use its built-in, battle-tested password hashing.
 * - Email confirmation must be DISABLED in Supabase Auth settings.
 * - Consent timestamp is stored with the profile.
 */
serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const body = await req.json()
    const name = String(body.name || '').trim()
    const password = String(body.password || '')
    const consent = body.consent === true
    const mobile = normalizeMobile(String(body.mobile || ''))

    if (name.length < 2 || name.length > 80) return json({ error: 'Invalid name' }, 400)
    if (!mobile) return json({ error: 'Invalid Indian mobile number' }, 400)
    if (password.length < 6 || password.length > 128) return json({ error: 'Password must be at least 6 characters' }, 400)
    if (!consent) return json({ error: 'Consent required' }, 400)

    // Optional Cloudflare Turnstile token (free tier). If TURNSTILE_SECRET is
    // not set, this check is skipped. Set TURNSTILE_ENABLED=true to require it.
    if (Deno.env.get('TURNSTILE_ENABLED') === 'true') {
      const token = String(body.turnstileToken || '')
      const verify = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ secret: Deno.env.get('TURNSTILE_SECRET'), response: token }),
      })
      const result = await verify.json()
      if (!result.success) return json({ error: 'Captcha failed' }, 400)
    }

    const admin = serviceClient()
    if (!(await rateLimit(admin, mobile, 'register', 5, 3600))) {
      return json({ error: 'Too many attempts. Try again later.' }, 429)
    }

    const email = syntheticEmail(mobile)
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // no confirmation email is sent
      user_metadata: { full_name: name, mobile, is_customer: true },
    })
    if (error) return json({ error: error.message }, 400)

    const { error: profileError } = await admin.from('customer_profiles').insert({
      user_id: data.user.id,
      full_name: name,
      mobile,
      email: body.email ? String(body.email).trim().slice(0, 200) || null : null,
      consent_accepted_at: new Date().toISOString(),
    })
    if (profileError) {
      // Roll back the auth user so the mobile number can be registered again.
      await admin.auth.admin.deleteUser(data.user.id)
      return json({ error: 'Could not save profile: ' + profileError.message }, 500)
    }

    // Sign in now so the browser gets a session and the cart survives checkout.
    const client = anonClient()
    const login = await client.auth.signInWithPassword({ email, password })
    if (login.error) return json({ error: 'Registered. Please log in.' }, 200)
    return json({ session: login.data.session, user: { id: data.user.id, mobile, name } })
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
