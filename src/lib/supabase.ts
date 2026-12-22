import { createClient } from '@supabase/supabase-js'

/**
 * Single Supabase client. The anon key is public by design; security is enforced
 * by Row Level Security (RLS) on every table. No service-role key is ever used
 * in the browser.
 */
const url = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) || '').trim()
const anon = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '').trim()

export const supabaseConfigured = Boolean(url && anon)

export const supabase = createClient(url || 'http://localhost:54321', anon || 'public-anon-key', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
})
