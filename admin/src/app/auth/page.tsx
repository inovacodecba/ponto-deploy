'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

export default function AuthPage() {
  const router  = useRouter()
  const [email,   setEmail]   = useState('')
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState('')

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      // 1. Pede token ao backend via Vercel rewrite /api/* → backend
      //    (usa service role internamente, sem anon key nem senha)
      const res = await fetch('/api/auth/admin-login', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ email: email.trim() }),
      })

      const json = await res.json()

      if (!res.ok) {
        setError(json.error ?? 'Erro ao autenticar')
        setLoading(false)
        return
      }

      // 2. Setar sessão diretamente com os tokens retornados pelo backend
      const { error: sessErr } = await supabase.auth.setSession({
        access_token:  json.access_token,
        refresh_token: json.refresh_token,
      })

      if (sessErr) {
        setError(sessErr.message)
        setLoading(false)
        return
      }

      router.push('/dashboard')
    } catch (err: any) {
      setError('Falha na conexão com o servidor')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-brand-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-white/10 rounded-2xl mb-4">
            <span className="text-3xl">⬛</span>
          </div>
          <h1 className="text-3xl font-extrabold text-white">Ponto Code</h1>
          <p className="text-white/60 mt-2">Painel Administrativo</p>
        </div>

        <form onSubmit={handleLogin} className="bg-white rounded-2xl p-8 shadow-xl">
          <h2 className="text-xl font-bold text-gray-900 mb-6">Entrar</h2>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">E-mail</label>
            <input
              type="email" required value={email} onChange={e => setEmail(e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              placeholder="seu@email.com"
            />
          </div>

          <button
            type="submit" disabled={loading}
            className="w-full mt-6 bg-brand-600 hover:bg-brand-700 text-white font-semibold py-3 rounded-xl transition disabled:opacity-50"
          >
            {loading ? 'Autenticando...' : 'Entrar'}
          </button>

          <p className="text-center text-xs text-gray-400 mt-4">
            Acesso restrito a administradores
          </p>
        </form>
      </div>
    </div>
  )
}
