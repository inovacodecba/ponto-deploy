import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/** Tolera erros comuns ao colar a variável no painel: espaços, aspas e falta de "https://". */
function clean(value: string | undefined) {
  const v = value?.trim().replace(/^["']+|["']+$/g, '').trim()
  return v || undefined
}

function normalizeUrl(value: string | undefined) {
  if (!value) return undefined
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`
  try {
    return new URL(withScheme).origin
  } catch {
    return null
  }
}

const url = normalizeUrl(clean(process.env.SUPABASE_URL))
const key = clean(process.env.SUPABASE_SERVICE_ROLE_KEY)

/** Configurações que faltam ou são inválidas. O servidor liga mesmo assim e responde dizendo o problema. */
export const missingConfig: string[] = []
if (url === undefined) missingConfig.push('SUPABASE_URL')
if (url === null) missingConfig.push('SUPABASE_URL (valor inválido)')
if (!key) missingConfig.push('SUPABASE_SERVICE_ROLE_KEY')
if (missingConfig.length) console.error(`Configuração com problema: ${missingConfig.join(', ')}`)

// Service role: bypasses RLS — usado apenas no backend, nunca exposto ao client
export const supabase: SupabaseClient = createClient(
  url || 'https://config-ausente.invalid',
  key || 'config-ausente',
  { auth: { autoRefreshToken: false, persistSession: false } },
)
