'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Loader2 } from 'lucide-react'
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
  const [isInvite, setIsInvite] = useState(false)
  const [useApp, setUseApp]     = useState(false)

  useEffect(() => {
    // Convites chegam com a sessão no fim do endereço (#access_token=...), formato que o
    // cliente do painel (PKCE) não lê sozinho. Links de "esqueci minha senha" chegam com ?code=.
    const hash = new URLSearchParams(window.location.hash.slice(1))
    if (hash.get('error_description')) setExpired(true)
    const accessToken = hash.get('access_token')
    const refreshToken = hash.get('refresh_token')
    if (hash.get('type') === 'invite') setIsInvite(true)
    if (accessToken && refreshToken) {
      supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken }).then(({ error }) => {
        window.history.replaceState(null, '', window.location.pathname)
        if (error) setExpired(true)
        else setReady(true)
      })
    }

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
    const { data, error } = await supabase.auth.updateUser({ password })
    if (error) { setError(error.message); setLoading(false); return }

    // Funcionário comum usa o app do celular, não o painel
    const { data: me } = await supabase.from('employees').select('role').eq('id', data.user.id).maybeSingle()
    if (me?.role === 'employee') {
      await supabase.auth.signOut()
      setUseApp(true)
      return
    }
    router.push('/dashboard')
  }

  if (useApp) {
    return (
      <AuthCard title="Senha criada!">
        <div className="flex flex-col items-center text-center">
          <CheckCircle2 className="mb-3 h-12 w-12 text-success" aria-hidden />
          <p className="text-sm text-muted">
            Agora abra o app <strong className="text-fg">Ponto Code</strong> no celular e entre com seu e-mail e a senha que você acabou de criar.
          </p>
        </div>
      </AuthCard>
    )
  }

  if (!ready) {
    return (
      <AuthCard title={expired ? 'Link inválido ou expirado' : 'Verificando o link…'}>
        {expired ? (
          <>
            <p className="text-sm text-muted">
              Os links valem por pouco tempo e só podem ser usados uma vez. Na tela de entrar, use “Esqueci minha senha” para receber um novo e abra o e-mail neste mesmo navegador.
            </p>
            <Link href="/auth" className={buttonClasses('primary', 'md', 'mt-5 w-full')}>Ir para a tela de entrar</Link>
          </>
        ) : (
          <div role="status" className="flex justify-center py-4"><Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Carregando" /></div>
        )}
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title={isInvite ? 'Bem-vindo ao Ponto Code' : 'Definir nova senha'}
      subtitle={isInvite ? 'Crie a senha que você vai usar para entrar.' : 'Escolha uma senha que só você saiba.'}
    >
      {error && <Alert tone="danger">{error}</Alert>}
      <form onSubmit={handleSave} className="space-y-4">
        <Field label={isInvite ? 'Senha' : 'Nova senha'} hint="Mínimo de 8 caracteres">
          <PasswordInput autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)} />
        </Field>
        <Field label="Repita a senha">
          <PasswordInput autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} />
        </Field>
        <Button type="submit" block loading={loading}>{isInvite ? 'Criar senha e entrar' : 'Salvar e entrar'}</Button>
      </form>
    </AuthCard>
  )
}
