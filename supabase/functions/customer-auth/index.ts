import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { anonClient, corsHeaders, json, normalizeMobile, rateLimit, serviceClient, syntheticEmail } from '../_shared/server.ts'

/**
 * Phone-first customer auth WITHOUT passwords, OTP, SMS or email.
 * - action "lookup": tells the checkout page whether a mobile is already registered.
 * - default: if the mobile exists, signs the customer in; otherwise creates the
 *   account (name + consent required) and signs in.
 * The phone number is NOT verified. Supabase Auth still stores the account with a
 * synthetic email and a random internal password that is rotated on every login,
 * so the customer never sees or needs a password.
 */
const randomPassword = () => crypto.randomUUID() + crypto.randomUUID()

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  try {
    const body = await req.json()
    const mobile = normalizeMobile(String(body.mobile || ''))
    if (!mobile) return json({ error: 'Enter a valid 10-digit mobile number' }, 400)
    const action = body.action === 'lookup' ? 'lookup' : 'login'

    const admin = serviceClient()
    const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    if (!(await rateLimit(admin, ip, `customer-${action}`, action === 'lookup' ? 60 : 20, 3600))) {
      return json({ error: 'Too many attempts. Try again later.' }, 429)
    }

    const { data: profile } = await admin
      .from('customer_profiles')
      .select('user_id, full_name, mobile, email')
      .eq('mobile', mobile)
      .maybeSingle()

    if (action === 'lookup') {
      return json({ exists: Boolean(profile), name: profile?.full_name ?? null })
    }

    let userId = profile?.user_id ?? ''
    let name = profile?.full_name ?? ''
    let email = profile?.email ?? null

    if (!profile) {
      const newName = String(body.name || '').trim()
      const consent = body.consent === true
      if (newName.length < 2 || newName.length > 80) return json({ error: 'Please enter your name' }, 400)
      if (!consent) return json({ error: 'Please accept the Privacy Notice' }, 400)
      if (!(await rateLimit(admin, mobile, 'register', 5, 3600))) {
        return json({ error: 'Too many attempts. Try again later.' }, 429)
      }
      const { data, error } = await admin.auth.admin.createUser({
        email: syntheticEmail(mobile),
        password: randomPassword(),
        email_confirm: true,
        user_metadata: { full_name: newName, mobile, is_customer: true },
      })
      if (error) {
        // Someone registered the same number at the same moment: continue as login.
        const again = await admin.from('customer_profiles').select('user_id, full_name, email').eq('mobile', mobile).maybeSingle()
        if (!again.data) return json({ error: error.message }, 400)
        userId = again.data.user_id
        name = again.data.full_name
        email = again.data.email
      } else {
        userId = data.user.id
        name = newName
        email = body.email ? String(body.email).trim().slice(0, 200) || null : null
        const { error: profileError } = await admin.from('customer_profiles').insert({
          user_id: userId,
          full_name: name,
          mobile,
          email,
          consent_accepted_at: new Date().toISOString(),
        })
        if (profileError) {
          await admin.auth.admin.deleteUser(userId)
          return json({ error: 'Could not save profile: ' + profileError.message }, 500)
        }
      }
    }

    // Rotate the internal password and sign in. The customer never needs it.
    const password = randomPassword()
    const updated = await admin.auth.admin.updateUserById(userId, { password })
    if (updated.error) return json({ error: 'Could not sign in' }, 500)
    const client = anonClient()
    const { data: login, error: loginError } = await client.auth.signInWithPassword({
      email: syntheticEmail(mobile),
      password,
    })
    if (loginError) return json({ error: 'Could not sign in' }, 500)
    return json({ isNew: !profile, session: login.session, user: { id: userId, name, mobile, email } })
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
