'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { clsx } from 'clsx'
import Link from 'next/link'
import { AlertTriangle, CalendarClock, Check, ChevronRight, Loader2, Mail, Pencil, Plus, RefreshCw, SearchX, Send, UserPlus, Users } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { normalize, usePersistentState } from '@/lib/hooks'
import { formatCpf, plural } from '@/lib/format'
import { useEnterOnce } from '@/lib/motion'
import type { Employee } from '@/types'
import { usePlatform } from '@/components/layout/platform'
import {
  Avatar, Badge, Button, Card, Chip, ChipRow, Dialog, EmptyState, Field, IconButton, Input, ListSkeleton,
  PageHeader, SearchInput, Select, Switch, ViewOptions, useConfirm, useToast, HoverArrow, hoverHighlightClasses, buttonClasses,
} from '@/components/ui'

type Role = Employee['role']
type StatusFilter = 'all' | 'active' | 'inactive'
type Columns = { position: boolean; department: boolean; role: boolean; status: boolean }

const ROLE_LABEL: Record<Role, string> = { employee: 'Funcionário', manager: 'Gestor', admin: 'Administrador' }

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[] | null>(null)
  const [error, setError]         = useState<string | false>(false)
  const [query, setQuery]         = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [creating, setCreating]   = useState(false)
  const enterRow  = useEnterOnce()
  const enterItem = useEnterOnce()
  const [cols, setCols] = usePersistentState<Columns>('employees-columns', { position: true, department: true, role: true, status: true })

  const load = useCallback(async () => {
    setError(false)
    try {
      const data = await apiFetch<{ employees: Employee[] }>('/api/employees')
      setEmployees(data.employees)
    } catch (err) {
      setError((err as Error).message || 'erro desconhecido')
    }
  }, [])

  useEffect(() => { load() }, [load])

  const counts = useMemo(() => {
    const list = employees ?? []
    const active = list.filter(e => e.is_active).length
    return { all: list.length, active, inactive: list.length - active }
  }, [employees])

  const visible = useMemo(() => {
    const q = normalize(query)
    return (employees ?? []).filter(e =>
      (statusFilter === 'all' || (statusFilter === 'active') === e.is_active) &&
      (!q || [e.name, e.position, e.department].some(v => normalize(v).includes(q))),
    )
  }, [employees, query, statusFilter])

  const editing = employees?.find(e => e.id === editingId) ?? null
  const updateLocal = (id: string, patch: Partial<Employee>) =>
    setEmployees(list => list?.map(e => (e.id === id ? { ...e, ...patch } : e)) ?? list)

  const details = (e: Employee) => [cols.position && e.position, cols.department && e.department].filter(Boolean).join(' · ')

  return (
    <>
      <PageHeader
        title="Equipe"
        subtitle={employees ? `${plural(counts.active, 'funcionário ativo', 'funcionários ativos')}` : 'Carregando…'}
        actions={
          <>
            <Link href="/schedules" className={buttonClasses('secondary', 'md', 'md:hidden')} aria-label="Jornadas"><CalendarClock className="h-4 w-4" aria-hidden /></Link>
            <Button icon={Plus} onClick={() => setCreating(true)}>
              <span className="sm:hidden">Novo</span>
              <span className="hidden sm:inline">Novo funcionário</span>
            </Button>
          </>
        }
      />

      <div className="mb-4 space-y-3">
        <div className="flex gap-2">
          <SearchInput value={query} onChange={setQuery} placeholder="Buscar nome, cargo, setor" label="Buscar funcionário" />
          <ViewOptions
            value={cols}
            onChange={setCols}
            options={[
              { key: 'position',   label: 'Cargo' },
              { key: 'department', label: 'Departamento' },
              { key: 'role',       label: 'Perfil de acesso' },
              { key: 'status',     label: 'Situação (ativo/inativo)' },
            ]}
          />
        </div>
        <ChipRow label="Filtrar por situação">
          <Chip active={statusFilter === 'all'} count={counts.all} onClick={() => setStatusFilter('all')}>Todos</Chip>
          <Chip active={statusFilter === 'active'} count={counts.active} onClick={() => setStatusFilter('active')}>Ativos</Chip>
          <Chip active={statusFilter === 'inactive'} count={counts.inactive} onClick={() => setStatusFilter('inactive')}>Inativos</Chip>
        </ChipRow>
      </div>

      <Card className="overflow-hidden">
        {error ? (
          <EmptyState
            tone="danger"
            icon={AlertTriangle}
            title="Não foi possível carregar a equipe"
            description={`Detalhe: ${error}`}
            action={<Button variant="secondary" icon={RefreshCw} onClick={load}>Tentar de novo</Button>}
          />
        ) : !employees ? (
          <ListSkeleton />
        ) : employees.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Nenhum funcionário cadastrado"
            description="Cadastre a equipe para que cada pessoa receba o convite e comece a bater ponto pelo app."
            action={<Button icon={UserPlus} onClick={() => setCreating(true)}>Cadastrar o primeiro</Button>}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Nada encontrado"
            description="Ninguém corresponde à busca ou ao filtro escolhido."
            action={<Button variant="secondary" onClick={() => { setQuery(''); setStatusFilter('all') }}>Limpar filtros</Button>}
          />
        ) : (
          <>
            {/* Computador: tabela */}
            <table className="hidden w-full text-sm md:table">
              <thead>
                <tr className="border-b bg-surface-2 text-left text-xs font-semibold uppercase tracking-wide text-subtle">
                  <th className="px-4 py-3">Nome</th>
                  {cols.position && <th className="px-4 py-3">Cargo</th>}
                  {cols.department && <th className="px-4 py-3">Departamento</th>}
                  {cols.role && <th className="px-4 py-3">Perfil</th>}
                  {cols.status && <th className="px-4 py-3">Situação</th>}
                  <th className="w-14 px-2 py-3"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((e, i) => (
                  <motion.tr key={e.id} {...enterRow(e.id, i)} className={clsx('transition-colors hover:bg-surface-2/60', !e.is_active && 'text-subtle')}>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-3">
                        <Avatar name={e.name} className="h-9 w-9" />
                        <button type="button" onClick={() => setEditingId(e.id)} className={`${hoverHighlightClasses} min-h-[44px] text-left font-medium text-fg`}>
                          {e.name}<HoverArrow />
                        </button>
                      </div>
                    </td>
                    {cols.position && <td className="px-4 py-2 text-muted">{e.position || '—'}</td>}
                    {cols.department && <td className="px-4 py-2 text-muted">{e.department || '—'}</td>}
                    {cols.role && <td className="px-4 py-2"><Badge tone={e.role === 'admin' ? 'primary' : 'neutral'}>{ROLE_LABEL[e.role]}</Badge></td>}
                    {cols.status && <td className="px-4 py-2"><StatusBadge employee={e} /></td>}
                    <td className="px-2 py-2 text-right">
                      <IconButton icon={Pencil} label={`Editar ${e.name}`} onClick={() => setEditingId(e.id)} />
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>

            {/* Celular: lista */}
            <ul className="divide-y md:hidden">
              {visible.map((e, i) => (
                <motion.li key={e.id} {...enterItem(e.id, i)}>
                  <button
                    type="button"
                    onClick={() => setEditingId(e.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors active:bg-surface-2"
                  >
                    <Avatar name={e.name} />
                    <span className="min-w-0 flex-1">
                      <span className={clsx('block truncate text-sm font-semibold', e.is_active ? 'text-fg' : 'text-subtle')}>{e.name}</span>
                      {details(e) && <span className="block truncate text-xs text-subtle">{details(e)}</span>}
                      {((cols.role && e.role !== 'employee') || (cols.status && (!e.is_active || e.tracks_time === false || e.has_access === false))) && (
                        <span className="mt-1 flex gap-1.5">
                          {cols.role && e.role !== 'employee' && <Badge tone={e.role === 'admin' ? 'primary' : 'neutral'}>{ROLE_LABEL[e.role]}</Badge>}
                          {cols.status && (!e.is_active || e.tracks_time === false || e.has_access === false) && <StatusBadge employee={e} />}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-subtle" aria-hidden />
                  </button>
                </motion.li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {editing && (
        <EditEmployeeDialog
          key={editing.id}
          employee={editing}
          onClose={() => setEditingId(null)}
          onSaved={patch => updateLocal(editing.id, patch)}
        />
      )}
      <NewEmployeeDialog open={creating} onClose={() => setCreating(false)} onCreated={load} />
    </>
  )
}

function StatusBadge({ employee: e }: { employee: Employee }) {
  if (!e.is_active) return <Badge>Inativo</Badge>
  if (e.tracks_time === false) return <Badge>Não bate ponto</Badge>
  if (e.has_access === false) return <Badge tone="warning">Sem acesso ainda</Badge>
  return <Badge tone="success">Ativo</Badge>
}

/* ---------------- Editar (salva sozinho) ---------------- */

type EditForm = { name: string; position: string; department: string; phone: string; role: Role; is_active: boolean; tracks_time: boolean }
type SaveState = 'idle' | 'saving' | 'saved' | 'error'

function EditEmployeeDialog({ employee, onClose, onSaved }: {
  employee: Employee
  onClose: () => void
  onSaved: (patch: Partial<Employee>) => void
}) {
  const initial: EditForm = {
    name: employee.name, position: employee.position ?? '', department: employee.department ?? '',
    phone: employee.phone ?? '', role: employee.role, is_active: employee.is_active,
    tracks_time: employee.tracks_time !== false,
  }
  const [form, setForm]           = useState(initial)
  const [open, setOpen]           = useState(true)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [nameError, setNameError] = useState<string>()
  const saved = useRef(initial)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const toast = useToast()
  const confirm = useConfirm()
  const [sending, setSending] = useState(false)

  async function sendAccess() {
    const ok = await confirm({
      title: `Enviar acesso para ${form.name}?`,
      description: 'A pessoa recebe um e-mail com um link para criar a senha. O link vale por pouco tempo e só funciona uma vez.',
      confirmLabel: 'Enviar e-mail',
    })
    if (!ok) return
    setSending(true)
    try {
      const { email } = await apiFetch<{ email: string }>(`/api/employees/${employee.id}/send-access`, { method: 'POST' })
      toast({ title: 'E-mail enviado', description: email })
    } catch (err) {
      toast({ tone: 'error', title: 'Não foi possível enviar', description: (err as Error).message })
    } finally {
      setSending(false)
    }
  }

  async function save(patch: Partial<EditForm>) {
    const diff: Partial<EditForm> = {}
    for (const [k, v] of Object.entries(patch) as [keyof EditForm, EditForm[keyof EditForm]][]) {
      const value = typeof v === 'string' ? v.trim() : v
      if (value !== saved.current[k]) (diff as Record<string, unknown>)[k] = value
    }
    if (Object.keys(diff).length === 0) return
    if (diff.name !== undefined && diff.name.length < 2) { setNameError('Informe o nome completo'); return }
    setNameError(undefined)

    setSaveState('saving')
    try {
      const body = Object.fromEntries(Object.entries(diff).map(([k, v]) => [k, v === '' ? null : v]))
      await apiFetch(`/api/employees/${employee.id}`, { method: 'PATCH', body: JSON.stringify(body) })
      saved.current = { ...saved.current, ...diff }
      onSaved(diff as Partial<Employee>)
      setSaveState('saved')
      toast({ title: 'Alterações salvas' })
    } catch (err) {
      setSaveState('error')
      toast({ tone: 'error', title: 'Não foi possível salvar', description: (err as Error).message })
    }
  }

  function setText(field: 'name' | 'position' | 'department' | 'phone', value: string) {
    setForm(f => ({ ...f, [field]: value }))
    clearTimeout(timer.current)
    timer.current = setTimeout(() => save({ [field]: value }), 900)
  }

  function flush(field: 'name' | 'position' | 'department' | 'phone') {
    clearTimeout(timer.current)
    save({ [field]: form[field] })
  }

  async function changeRole(role: Role) {
    if (role === 'admin' && saved.current.role !== 'admin') {
      const ok = await confirm({
        title: `Tornar ${form.name} administrador?`,
        description: 'Administradores podem cadastrar e desativar pessoas, aprovar ajustes e ver todos os relatórios.',
        confirmLabel: 'Tornar administrador',
      })
      if (!ok) return
    }
    setForm(f => ({ ...f, role }))
    save({ role })
  }

  async function changeActive(is_active: boolean) {
    if (!is_active) {
      const ok = await confirm({
        title: `Desativar ${form.name}?`,
        description: 'A pessoa não conseguirá mais entrar no app nem no painel. O histórico continua guardado e você pode reativar quando quiser.',
        confirmLabel: 'Desativar',
        tone: 'danger',
      })
      if (!ok) return
    }
    setForm(f => ({ ...f, is_active }))
    save({ is_active })
  }

  function changeTracks(tracks_time: boolean) {
    setForm(f => ({ ...f, tracks_time }))
    save({ tracks_time })
  }

  function close() {
    if (timer.current) {
      clearTimeout(timer.current)
      save({ name: form.name, position: form.position, department: form.department, phone: form.phone })
    }
    setOpen(false)
    setTimeout(onClose, 250)
  }

  const status = {
    idle:   null,
    saving: <span className="flex items-center gap-1 text-xs text-subtle"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />Salvando…</span>,
    saved:  <span className="flex items-center gap-1 text-xs text-success"><Check className="h-3.5 w-3.5" aria-hidden />Salvo</span>,
    error:  <span className="flex items-center gap-1 text-xs text-danger"><AlertTriangle className="h-3.5 w-3.5" aria-hidden />Não salvo</span>,
  }[saveState]

  return (
    <Dialog
      open={open}
      onClose={close}
      title={form.name || 'Funcionário'}
      description="As alterações são salvas automaticamente."
      headerAside={<div aria-live="polite" className="mt-1.5">{status}</div>}
      footer={<Button variant="secondary" onClick={close}>Concluir</Button>}
    >
      <div className="space-y-4">
        <Field label="Nome completo" required error={nameError}>
          <Input value={form.name} onChange={e => setText('name', e.target.value)} onBlur={() => flush('name')} autoComplete="off" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Cargo">
            <Input value={form.position} onChange={e => setText('position', e.target.value)} onBlur={() => flush('position')} />
          </Field>
          <Field label="Departamento">
            <Input value={form.department} onChange={e => setText('department', e.target.value)} onBlur={() => flush('department')} />
          </Field>
        </div>
        <Field label="Telefone">
          <Input type="tel" inputMode="tel" value={form.phone} onChange={e => setText('phone', e.target.value)} onBlur={() => flush('phone')} placeholder="(65) 99999-0000" />
        </Field>
        <Field label="Perfil de acesso" hint="Gestores aprovam ajustes; administradores também gerenciam a equipe.">
          <Select value={form.role} onChange={e => changeRole(e.target.value as Role)}>
            <option value="employee">Funcionário</option>
            <option value="manager">Gestor</option>
            <option value="admin">Administrador</option>
          </Select>
        </Field>
        <ScheduleField employee={employee} onSaved={id => onSaved({ schedule_id: id } as Partial<Employee>)} />
        {employee.cpf && <p className="text-sm text-muted">CPF: <span className="tabular-nums text-fg">{formatCpf(employee.cpf)}</span></p>}
        <div className="divide-y border-t pt-2">
          <Switch
            label="Entra no banco de horas"
            description={form.tracks_time ? 'Bate ponto e aparece nos relatórios de horas' : 'Não bate ponto (ex.: administradores)'}
            checked={form.tracks_time}
            onChange={changeTracks}
          />
          <Switch
            label="Cadastro ativo"
            description={form.is_active ? 'Pode entrar no app' : 'Desativado — não entra no app nem no painel'}
            checked={form.is_active}
            onChange={changeActive}
          />
        </div>
        {form.is_active && (
          <div className="border-t pt-4">
            <p className="text-sm font-medium text-fg">Acesso ao app</p>
            <p className="mt-1 text-sm text-muted">
              {employee.has_access ? 'Já entrou no app. Se esqueceu a senha, envie um link para trocar.' : 'Ainda não criou a senha. Envie o link quando o app estiver pronto para a pessoa usar.'}
            </p>
            <Button variant="secondary" icon={Mail} block className="mt-3" loading={sending} onClick={sendAccess}>
              Enviar acesso por e-mail
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  )
}

function ScheduleField({ employee, onSaved }: { employee: Employee; onSaved: (id: string | null) => void }) {
  const [schedules, setSchedules] = useState<{ id: string; name: string; entry_time: string; exit_time: string }[] | null>(null)
  const [value, setValue] = useState<string>(employee.schedule_id ?? '')
  const toast = useToast()

  useEffect(() => {
    apiFetch<{ schedules: { id: string; name: string; entry_time: string; exit_time: string }[] }>('/api/schedules')
      .then(d => setSchedules(d.schedules)).catch(() => setSchedules([]))
  }, [])

  async function change(id: string) {
    const previous = value
    setValue(id)
    try {
      await apiFetch(`/api/employees/${employee.id}/schedule`, { method: 'PUT', body: JSON.stringify({ schedule_id: id || null }) })
      onSaved(id || null)
      toast({ title: 'Jornada atualizada', description: 'Vale a partir de hoje.' })
    } catch (err) {
      setValue(previous)
      toast({ tone: 'error', title: 'Não foi possível salvar', description: (err as Error).message })
    }
  }

  return (
    <Field label="Jornada" hint={schedules && schedules.length === 0 ? 'Nenhuma jornada criada ainda. Crie em Jornadas.' : 'Usada para calcular atrasos, horas extras e faltas.'}>
      <Select value={value} onChange={e => change(e.target.value)} disabled={!schedules}>
        <option value="">Sem jornada definida</option>
        {(schedules ?? []).map(s => <option key={s.id} value={s.id}>{s.name} ({s.entry_time.slice(0, 5)}–{s.exit_time.slice(0, 5)})</option>)}
      </Select>
    </Field>
  )
}

/* ---------------- Novo funcionário ---------------- */

const emptyNew = { name: '', email: '', cpf: '', position: '', department: '', role: 'employee' as Role }

function NewEmployeeDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm]       = useState(emptyNew)
  const [errors, setErrors]   = useState<Partial<Record<keyof typeof emptyNew, string>>>({})
  const [loading, setLoading] = useState(false)
  const toast = useToast()
  const platform = usePlatform()

  useEffect(() => { if (open) { setForm(emptyNew); setErrors({}) } }, [open])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    if (form.name.trim().length < 2) next.name = 'Informe o nome completo'
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'E-mail inválido'
    if (form.cpf && form.cpf.length !== 11) next.cpf = 'O CPF precisa ter 11 números'
    setErrors(next)
    if (Object.keys(next).length) return

    setLoading(true)
    try {
      const body = Object.fromEntries(Object.entries({ ...form, email: form.email.trim(), name: form.name.trim() }).filter(([, v]) => v !== ''))
      await apiFetch('/api/employees', { method: 'POST', body: JSON.stringify(body) })
      toast({ title: 'Convite enviado', description: `${form.name.trim()} vai receber um e-mail para criar a senha.` })
      onCreated()
      onClose()
    } catch (err) {
      toast({ tone: 'error', title: 'Não foi possível cadastrar', description: (err as Error).message })
    } finally {
      setLoading(false)
    }
  }

  const set = (k: keyof typeof emptyNew) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [k]: k === 'cpf' ? e.target.value.replace(/\D/g, '').slice(0, 11) : e.target.value }))

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Novo funcionário"
      description={
        (platform.companies?.length ?? 0) > 1
          ? <>Será cadastrado na empresa <strong className="text-fg">{platform.activeCompany?.name}</strong>. A pessoa recebe um convite por e-mail para criar a senha do app.</>
          : 'A pessoa recebe um convite por e-mail para criar a senha do app.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="new-employee" icon={Send} loading={loading}>Cadastrar e enviar convite</Button>
        </>
      }
    >
      <form id="new-employee" onSubmit={submit} noValidate className="space-y-4">
        <Field label="Nome completo" required error={errors.name}>
          <Input value={form.name} onChange={set('name')} autoComplete="off" />
        </Field>
        <Field label="E-mail" required error={errors.email}>
          <Input type="email" inputMode="email" autoCapitalize="none" value={form.email} onChange={set('email')} placeholder="nome@empresa.com.br" />
        </Field>
        <Field label="CPF" hint="Opcional" error={errors.cpf}>
          <Input inputMode="numeric" value={formatCpf(form.cpf)} onChange={set('cpf')} placeholder="000.000.000-00" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Cargo"><Input value={form.position} onChange={set('position')} /></Field>
          <Field label="Departamento"><Input value={form.department} onChange={set('department')} /></Field>
        </div>
        <Field label="Perfil de acesso">
          <Select value={form.role} onChange={set('role')}>
            <option value="employee">Funcionário</option>
            <option value="manager">Gestor</option>
            <option value="admin">Administrador</option>
          </Select>
        </Field>
      </form>
    </Dialog>
  )
}
