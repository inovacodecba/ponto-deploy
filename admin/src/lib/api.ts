import { supabase } from './supabase'

// No browser: URL relativa (mesmo domínio via Vercel rewrite /api/*)
// No servidor Next.js: API_URL injetado pela binding do Vercel
// Em dev local: localhost:3000
const API =
  typeof window !== 'undefined'
    ? (process.env.NEXT_PUBLIC_API_URL ?? '')
    : (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000')

async function authHeaders(): Promise<HeadersInit> {
  const { data: { session } } = await supabase.auth.getSession()
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(await authHeaders()),
      ...init.headers,
    },
  })

  const json = await res.json().catch(() => null)
  if (!res.ok) throw new Error(json?.error ?? `Erro ${res.status} ao falar com o servidor`)
  if (json === null) throw new Error('Resposta inválida do servidor')
  return json as T
}

export async function apiDownloadBlob(path: string): Promise<{ blob: Blob; filename: string }> {
  const res = await fetch(`${API}${path}`, {
    headers: { ...(await authHeaders()) },
  })

  if (!res.ok) {
    const json = await res.json().catch(() => ({}))
    throw new Error((json as any).error ?? `Erro ${res.status}`)
  }

  const disposition = res.headers.get('Content-Disposition') ?? ''
  const match = disposition.match(/filename="([^"]+)"/)
  const filename = match ? match[1] : 'download.pdf'
  const blob = await res.blob()
  return { blob, filename }
}
