'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Button, Dialog, Field, useToast } from '@/components/ui'
import { Alert, PasswordInput } from './AuthCard'

/** forced: troca obrigatória no primeiro acesso com senha provisória (pode fechar e trocar depois). */
export function ChangePasswordDialog({ open, onClose, forced = false }: { open: boolean; onClose: () => void; forced?: boolean }) {
  const [current, setCurrent] = useState('')
  const [next, setNext]       = useState('')
  const [repeat, setRepeat]   = useState('')
  const [saving, setSaving]   = useState(false)
  const [error, setError]     = useState('')
  const toast = useToast()

  useEffect(() => { if (open) { setCurrent(''); setNext(''); setRepeat(''); setError('') } }, [open])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (next.length < 8) { setError('A nova senha precisa ter pelo menos 8 caracteres.'); return }
    if (next !== repeat) { setError('As duas senhas novas não são iguais.'); return }
    if (next === current) { setError('A nova senha precisa ser diferente da atual.'); return }

    setSaving(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const email = session?.user.email
      if (!email) throw new Error('Sua sessão expirou. Entre de novo.')
      // Confere a senha atual antes de trocar
      const check = await supabase.auth.signInWithPassword({ email, password: current })
      if (check.error) throw new Error('A senha atual está incorreta.')
      const { error } = await supabase.auth.updateUser({ password: next, data: { must_change_password: false } })
      if (error) throw new Error(error.message)
      toast({ title: 'Senha alterada', description: 'Use a nova senha no próximo acesso.' })
      onClose()
      if (forced) window.location.reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={forced ? 'Crie sua senha' : 'Trocar senha'}
      description={forced ? 'Você entrou com uma senha provisória. Recomendamos criar uma senha que só você saiba.' : 'Escolha uma senha que só você saiba.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{forced ? "Agora não" : "Cancelar"}</Button>
          <Button type="submit" form="change-password" loading={saving}>Salvar nova senha</Button>
        </>
      }
    >
      <form id="change-password" onSubmit={submit} noValidate className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label={forced ? "Senha provisória" : "Senha atual"}>
          <PasswordInput autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} />
        </Field>
        <Field label="Nova senha" hint="Mínimo de 8 caracteres">
          <PasswordInput autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} />
        </Field>
        <Field label="Repita a nova senha">
          <PasswordInput autoComplete="new-password" value={repeat} onChange={e => setRepeat(e.target.value)} />
        </Field>
      </form>
    </Dialog>
  )
}

/** Abre a troca obrigatória se a conta estiver com senha provisória. */
export function ForcePasswordChange() {
  const [must, setMust] = useState(false)
  useEffect(() => {
    // getUser lê do servidor (não do login guardado), então reflete mudanças feitas depois do login
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user?.user_metadata?.must_change_password) setMust(true)
    })
  }, [])
  return <ChangePasswordDialog open={must} forced onClose={() => setMust(false)} />
}
