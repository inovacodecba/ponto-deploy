'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Button, Field, buttonClasses } from '@/components/ui'
import { Alert, AuthCard, PasswordInput } from '@/components/layout/AuthCard'

export default function AuthCallbackPage() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm]   = useState('')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const [ready, setReady]       = useState(false)
  const [expired, setExpired]   = useState(false)

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) setReady(true)
    })
    // O evento pode ter disparado antes do listener existir
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true)
    })
    const timeout = setTimeout(() => setExpired(true), 10000)
    return () => { sub.subscription.unsubscribe(); clearTimeout(timeout) }
  }, [])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 8) { setError('A senha precisa ter pelo menos 8 caracteres.'); return }
    if (password !== confirm) { setError('As duas senhas não são iguais.'); return }
    setLoading(true)
    setError('')
    const { error } = await supabase.auth.updateUser({ password })
    if (error) { setError(error.message); setLoading(false); return }
    router.push('/dashboard')
  }

  if (!ready) {
    return (
      <AuthCard title={expired ? 'Link inválido ou expirado' : 'Verificando o link…'}>
        {expired ? (
          <>
            <p className="text-sm text-muted">Peça um novo link na tela de login e abra o e-mail neste mesmo navegador.</p>
            <Link href="/auth" className={buttonClasses('primary', 'md', 'mt-5 w-full')}>Voltar ao login</Link>
          </>
        ) : (
          <div role="status" className="flex justify-center py-4"><Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Carregando" /></div>
        )}
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Definir nova senha" subtitle="Escolha uma senha que só você saiba.">
      {error && <Alert tone="danger">{error}</Alert>}
      <form onSubmit={handleSave} className="space-y-4">
        <Field label="Nova senha" hint="Mínimo de 8 caracteres">
          <PasswordInput autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)} />
        </Field>
        <Field label="Repita a nova senha">
          <PasswordInput autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} />
        </Field>
        <Button type="submit" block loading={loading}>Salvar e entrar</Button>
      </form>
    </AuthCard>
  )
}
