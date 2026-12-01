import { createClient } from '@supabase/supabase-js'

const url  = process.env.SUPABASE_URL!
const key  = process.env.SUPABASE_SERVICE_ROLE_KEY!

if (!url || !key) {
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required')
}

// Service role: bypasses RLS — usado apenas no backend, nunca exposto ao client
export const supabase = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false }
})
