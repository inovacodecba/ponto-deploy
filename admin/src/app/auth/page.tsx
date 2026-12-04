'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogIn } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Button, Field, Input } from '@/components/ui'
import { Alert, AuthCard, PasswordInput } from '@/components/layout/AuthCard'
import { prepareWelcome } from '@/components/layout/WelcomeSplash'

export default function AuthPage() {
  const router = useRouter()
  const [email, setEmail]         = useState('')
  const [password, setPassword]   = useState('')
  const [loading, setLoading]     = useState(false)
  const [resetting, setResetting] = useState(false)
  const [error, setError]         = useState('')
  const [resetSent, setResetSent] = useState(false)

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) {
      setError('E-mail ou senha incorretos.')
      setLoading(false)
      return
    }
    await prepareWelcome()
    router.push('/dashboard')
  }

  async function handleReset() {
    if (!email.trim()) { setError('Digite seu e-mail acima para receber o link.'); return }
    setResetting(true)
    setError('')
    const redirectTo = `${window.location.origin}/auth/callback`
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo })
    setResetting(false)
    if (error) { setError(error.message); return }
    setResetSent(true)
  }

  return (
    <AuthCard title="Entrar" subtitle="Acesso restrito a administradores e gestores.">
      {error && <Alert tone="danger">{error}</Alert>}
      {resetSent && <Alert tone="success">Enviamos um link para {email.trim()}. Abra o e-mail neste mesmo navegador.</Alert>}

      <form onSubmit={handleLogin} className="space-y-4">
        <Field label="E-mail">
          <Input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" required value={email} onChange={e => setEmail(e.target.value)} placeholder="voce@empresa.com.br" />
        </Field>
        <Field label="Senha">
          <PasswordInput autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" icon={LogIn} block loading={loading}>Entrar</Button>
      </form>

      {!resetSent && (
        <Button variant="ghost" block className="mt-2" loading={resetting} onClick={handleReset}>
          Esqueci minha senha
        </Button>
      )}
    </AuthCard>
  )
}
