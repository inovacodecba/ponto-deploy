import { createClient } from '@supabase/supabase-js'

/** Configurações obrigatórias que faltam. O servidor liga mesmo assim e responde dizendo o que falta. */
export const missingConfig = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].filter(k => !process.env[k])
if (missingConfig.length) console.error(`Configuração ausente: ${missingConfig.join(', ')}`)

// Service role: bypasses RLS — usado apenas no backend, nunca exposto ao client
export const supabase = createClient(
  process.env.SUPABASE_URL ?? 'http://config-ausente.invalid',
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'config-ausente',
  { auth: { autoRefreshToken: false, persistSession: false } },
)
