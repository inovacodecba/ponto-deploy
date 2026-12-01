import { supabase } from './supabase'

// Troque pela URL do Vercel após o deploy
export const API_URL = __DEV__
  ? 'http://localhost:3000'
  : 'https://ponto-backend.vercel.app'

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession()

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(session?.access_token
        ? { Authorization: `Bearer ${session.access_token}` }
        : {}),
      ...options.headers,
    },
  })

  const json = await res.json()

  if (!res.ok) {
    throw new Error(json.error ?? `Erro ${res.status}`)
  }

  return json as T
}
