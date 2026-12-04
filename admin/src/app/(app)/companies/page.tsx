'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle, ArrowRight, Building2, Clock, Eye, Lock, Plus, RefreshCw, SearchX, Send, ShieldCheck, Users } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { normalize } from '@/lib/hooks'
import { formatCnpj, plural } from '@/lib/format'
import { useEnterOnce } from '@/lib/motion'
import { switchCompany, usePlatform } from '@/components/layout/platform'
import {
  Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, SearchInput, Skeleton, useToast,
} from '@/components/ui'

interface Company {
  id: string
  name: string
  cnpj: string | null
  is_active: boolean
  created_at: string
  active_employees: number
  admins: { id: string; name: string; email: string | null; invite_accepted: boolean }[]
}

export default function CompaniesPage() {
  const [companies, setCompanies] = useState<Company[] | null>(null)
  const [state, setState]         = useState<'ok' | 'error' | 'forbidden'>('ok')
  const [query, setQuery]         = useState('')
  const [creating, setCreating]   = useState(false)
  const [opening, setOpening]     = useState<string | null>(null)
  const enter = useEnterOnce()
  const { activeCompany } = usePlatform()
  const toast = useToast()

  async function open(id: string) {
    setOpening(id)
    try {
      await switchCompany(id)
    } catch (err) {
      setOpening(null)
      toast({ tone: 'error', title: 'Não foi possível abrir a empresa', description: (err as Error).message })
    }
  }

  const load = useCallback(async () => {
    setState('ok')
    try {
      const data = await apiFetch<{ companies: Company[] }>('/api/platform/companies')
      setCompanies(data.companies)
    } catch (err) {
      setState(/restrito|403/i.test((err as Error).message) ? 'forbidden' : 'error')
    }
  }, [])

  useEffect(() => { load() }, [load])

  const visible = useMemo(() => {
    const q = normalize(query)
    const digits = query.replace(/\D/g, '')
    return (companies ?? []).filter(c =>
      !q ||
      normalize(c.name).includes(q) ||
      (digits && c.cnpj?.includes(digits)) ||
      c.admins.some(a => normalize(a.name).includes(q) || normalize(a.email).includes(q)),
    )
  }, [companies, query])

  if (state === 'forbidden') {
    return (
      <Card>
        <EmptyState icon={Lock} title="Área restrita" description="Só o dono da plataforma pode ver e cadastrar empresas." />
      </Card>
    )
  }

  return (
    <>
      <PageHeader
        title="Empresas"
        subtitle={companies ? `${plural(companies.length, 'empresa usando', 'empresas usando')} o Ponto Code` : 'Carregando…'}
        actions={
          <Button icon={Plus} onClick={() => setCreating(true)}>
            <span className="sm:hidden">Nova</span>
            <span className="hidden sm:inline">Nova empresa</span>
          </Button>
        }
      />

      {companies && companies.length > 3 && (
        <div className="mb-4">
          <SearchInput value={query} onChange={setQuery} placeholder="Buscar empresa, CNPJ ou admin" label="Buscar empresa" />
        </div>
      )}

      {state === 'error' ? (
        <Card>
          <EmptyState
            tone="danger"
            icon={AlertTriangle}
            title="Não foi possível carregar as empresas"
            description="Verifique a internet e tente de novo."
            action={<Button variant="secondary" icon={RefreshCw} onClick={load}>Tentar de novo</Button>}
          />
        </Card>
      ) : !companies ? (
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1].map(i => <Card key={i} className="space-y-3 p-5"><Skeleton className="h-5 w-1/2" /><Skeleton className="h-4 w-1/3" /><Skeleton className="h-14 w-full" /></Card>)}
        </div>
      ) : companies.length === 0 ? (
        <Card>
          <EmptyState
            icon={Building2}
            title="Nenhuma empresa cadastrada"
            description="Cadastre a primeira empresa cliente. O administrador dela recebe um convite por e-mail para entrar."
            action={<Button icon={Plus} onClick={() => setCreating(true)}>Cadastrar empresa</Button>}
          />
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState icon={SearchX} title="Nada encontrado" action={<Button variant="secondary" onClick={() => setQuery('')}>Limpar busca</Button>} />
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {visible.map((c, i) => (
            <motion.li key={c.id} {...enter(c.id, i)}>
              <Card className="flex h-full flex-col p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold text-fg">{c.name}</h2>
                    <p className="mt-0.5 text-sm tabular-nums text-subtle">{c.cnpj ? `CNPJ ${formatCnpj(c.cnpj)}` : 'Sem CNPJ'}</p>
                  </div>
                  {c.id === activeCompany?.id
                    ? <Badge tone="primary" icon={Eye}>Vendo agora</Badge>
                    : !c.is_active && <Badge>Desativada</Badge>}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge icon={Users}>{plural(c.active_employees, 'pessoa ativa', 'pessoas ativas')}</Badge>
                  <Badge icon={Clock}>Desde {new Date(c.created_at).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' })}</Badge>
                </div>

                <div className="mt-4 space-y-2 border-t pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-subtle">Administrador</p>
                  {c.admins.length === 0 ? (
                    <p className="text-sm text-muted">Nenhum administrador</p>
                  ) : (
                    c.admins.map(a => (
                      <div key={a.id} className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-fg">{a.name}</p>
                          {a.email && <p className="truncate text-xs text-subtle">{a.email}</p>}
                        </div>
                        {a.invite_accepted
                          ? <Badge tone="success" icon={ShieldCheck}>Ativo</Badge>
                          : <Badge tone="warning" icon={Send}>Convite pendente</Badge>}
                      </div>
                    ))
                  )}
                </div>

                {c.id !== activeCompany?.id && (
                  <Button variant="secondary" block className="mt-4" loading={opening === c.id} disabled={!!opening} onClick={() => open(c.id)}>
                    Abrir painel desta empresa <ArrowRight className="h-4 w-4" aria-hidden />
                  </Button>
                )}
              </Card>
            </motion.li>
          ))}
        </ul>
      )}

      <NewCompanyDialog open={creating} onClose={() => setCreating(false)} onCreated={load} />
    </>
  )
}

const emptyForm = { name: '', cnpj: '', admin_name: '', admin_email: '' }

function NewCompanyDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm]       = useState(emptyForm)
  const [errors, setErrors]   = useState<Partial<Record<keyof typeof emptyForm, string>>>({})
  const [loading, setLoading] = useState(false)
  const toast = useToast()

  useEffect(() => { if (open) { setForm(emptyForm); setErrors({}) } }, [open])

  const set = (k: keyof typeof emptyForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [k]: k === 'cnpj' ? e.target.value.replace(/\D/g, '').slice(0, 14) : e.target.value }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    if (form.name.trim().length < 2) next.name = 'Informe o nome da empresa'
    if (form.cnpj && form.cnpj.length !== 14) next.cnpj = 'O CNPJ precisa ter 14 números'
    if (form.admin_name.trim().length < 2) next.admin_name = 'Informe o nome do administrador'
    if (!/^\S+@\S+\.\S+$/.test(form.admin_email.trim())) next.admin_email = 'E-mail inválido'
    setErrors(next)
    if (Object.keys(next).length) return

    setLoading(true)
    try {
      await apiFetch('/api/platform/companies', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          cnpj: form.cnpj || undefined,
          admin_name: form.admin_name.trim(),
          admin_email: form.admin_email.trim(),
        }),
      })
      toast({ title: 'Empresa criada', description: `Convite enviado para ${form.admin_email.trim()}.` })
      onCreated()
      onClose()
    } catch (err) {
      const message = (err as Error).message
      // Erro de um campo aparece no próprio campo; o aviso flutuante cobriria o campo no celular
      if (/e-mail/i.test(message)) setErrors({ admin_email: message })
      else if (/CNPJ/i.test(message)) setErrors({ cnpj: message })
      else toast({ tone: 'error', title: 'Não foi possível criar a empresa', description: message })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Nova empresa"
      description="O administrador recebe um convite por e-mail para criar a senha e cadastrar a equipe."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="new-company" icon={Send} loading={loading}>Criar e enviar convite</Button>
        </>
      }
    >
      <form id="new-company" onSubmit={submit} noValidate className="space-y-4">
        <Field label="Nome da empresa" required error={errors.name}>
          <Input value={form.name} onChange={set('name')} placeholder="Ex.: Construtora Horizonte" autoComplete="organization" />
        </Field>
        <Field label="CNPJ" hint="Opcional" error={errors.cnpj}>
          <Input inputMode="numeric" value={formatCnpj(form.cnpj)} onChange={set('cnpj')} placeholder="00.000.000/0000-00" />
        </Field>
        <fieldset className="space-y-4 rounded-sm border p-3">
          <legend className="px-1 text-sm font-medium text-fg">Administrador da empresa</legend>
          <Field label="Nome completo" required error={errors.admin_name}>
            <Input value={form.admin_name} onChange={set('admin_name')} autoComplete="off" />
          </Field>
          <Field label="E-mail" required error={errors.admin_email}>
            <Input type="email" inputMode="email" autoCapitalize="none" value={form.admin_email} onChange={set('admin_email')} placeholder="nome@empresa.com.br" />
          </Field>
        </fieldset>
      </form>
    </Dialog>
  )
}
