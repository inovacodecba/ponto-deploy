'use client'

import { useCallback, useEffect, useState } from 'react'
import { clsx } from 'clsx'
import { AlertTriangle, CalendarClock, Clock, Pencil, Plus, RefreshCw, Trash2, Users } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { plural } from '@/lib/format'
import {
  Badge, Button, Card, Dialog, EmptyState, Field, IconButton, Input, PageHeader, Skeleton, useConfirm, useToast,
} from '@/components/ui'

interface Schedule {
  id: string
  name: string
  entry_time: string
  exit_time: string
  break_start: string | null
  break_end: string | null
  expected_hours: number
  work_days: number[]
  employees_count: number
}

const WEEK = [
  { n: 1, short: 'Seg' }, { n: 2, short: 'Ter' }, { n: 3, short: 'Qua' }, { n: 4, short: 'Qui' },
  { n: 5, short: 'Sex' }, { n: 6, short: 'Sáb' }, { n: 7, short: 'Dom' },
]
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : '')
const hm = (h: number) => `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, '0')}`

export default function SchedulesPage() {
  const [list, setList]       = useState<Schedule[] | null>(null)
  const [error, setError]     = useState<string | false>(false)
  const [editing, setEditing] = useState<Schedule | 'new' | null>(null)
  const confirm = useConfirm()
  const toast   = useToast()

  const load = useCallback(async () => {
    setError(false)
    try {
      const data = await apiFetch<{ schedules: Schedule[] }>('/api/schedules')
      setList(data.schedules)
    } catch (err) {
      setError((err as Error).message)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function remove(s: Schedule) {
    const ok = await confirm({ title: `Excluir a jornada "${s.name}"?`, description: 'Só é possível excluir jornadas que ninguém está usando.', confirmLabel: 'Excluir', tone: 'danger' })
    if (!ok) return
    try {
      await apiFetch(`/api/schedules/${s.id}`, { method: 'DELETE' })
      setList(l => l?.filter(x => x.id !== s.id) ?? l)
      toast({ title: 'Jornada excluída' })
    } catch (err) {
      toast({ tone: 'error', title: 'Não foi possível excluir', description: (err as Error).message })
    }
  }

  return (
    <>
      <PageHeader
        title="Jornadas"
        subtitle="Horário de trabalho de cada grupo. É com ele que o sistema calcula atrasos, extras e faltas."
        actions={<Button icon={Plus} onClick={() => setEditing('new')}><span className="sm:hidden">Nova</span><span className="hidden sm:inline">Nova jornada</span></Button>}
      />

      <Card className="mb-4 bg-primary-soft p-4 text-sm text-primary-soft-fg">
        Regra da CLT (art. 58, §1º): variações de até <strong>5 minutos</strong> na entrada ou na saída, somando no máximo <strong>10 minutos no dia</strong>, não contam como atraso nem como hora extra. Passou disso, conta o tempo todo.
      </Card>

      {error ? (
        <Card><EmptyState tone="danger" icon={AlertTriangle} title="Não foi possível carregar" description={`Detalhe: ${error}`} action={<Button variant="secondary" icon={RefreshCw} onClick={load}>Tentar de novo</Button>} /></Card>
      ) : !list ? (
        <div className="grid gap-3 md:grid-cols-2">{[0, 1].map(i => <Card key={i} className="space-y-3 p-5"><Skeleton className="h-5 w-1/2" /><Skeleton className="h-4 w-3/4" /></Card>)}</div>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState icon={CalendarClock} title="Nenhuma jornada cadastrada" description="Crie a jornada (ex.: Comercial, 08:00 às 17:00, segunda a sexta) e depois escolha a jornada de cada pessoa em Equipe." action={<Button icon={Plus} onClick={() => setEditing('new')}>Criar a primeira jornada</Button>} />
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map(s => (
            <li key={s.id}>
              <Card className="flex h-full flex-col p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-semibold text-fg">{s.name}</h2>
                  <Badge icon={Users}>{plural(s.employees_count, 'pessoa', 'pessoas')}</Badge>
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-sm text-fg"><Clock className="h-4 w-4 text-subtle" aria-hidden />{hhmm(s.entry_time)} às {hhmm(s.exit_time)}{s.break_start && <span className="text-muted"> · intervalo {hhmm(s.break_start)}–{hhmm(s.break_end)}</span>}</p>
                <p className="mt-1 text-sm text-muted">{hm(s.expected_hours)} por dia · {WEEK.filter(w => s.work_days.includes(w.n)).map(w => w.short).join(', ')}</p>
                <div className="mt-auto flex gap-2 pt-4">
                  <Button variant="secondary" icon={Pencil} className="flex-1" onClick={() => setEditing(s)}>Editar</Button>
                  <IconButton icon={Trash2} label={`Excluir ${s.name}`} variant="danger-ghost" onClick={() => remove(s)} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <ScheduleDialog schedule={editing} onClose={() => setEditing(null)} onSaved={load} />
    </>
  )
}

const emptyForm = { name: '', entry_time: '08:00', exit_time: '17:00', break_start: '12:00', break_end: '13:00', work_days: [1, 2, 3, 4, 5] }

function ScheduleDialog({ schedule, onClose, onSaved }: { schedule: Schedule | 'new' | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm]     = useState(emptyForm)
  const [noBreak, setNoBreak] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState('')
  const toast = useToast()
  const open = schedule !== null

  useEffect(() => {
    if (!schedule) return
    setError('')
    if (schedule === 'new') { setForm(emptyForm); setNoBreak(false); return }
    setForm({
      name: schedule.name, entry_time: hhmm(schedule.entry_time), exit_time: hhmm(schedule.exit_time),
      break_start: hhmm(schedule.break_start), break_end: hhmm(schedule.break_end), work_days: schedule.work_days,
    })
    setNoBreak(!schedule.break_start)
  }, [schedule])

  const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
  const daily = form.entry_time && form.exit_time
    ? (mins(form.exit_time) - mins(form.entry_time) - (!noBreak && form.break_start && form.break_end ? mins(form.break_end) - mins(form.break_start) : 0)) / 60
    : 0

  function toggleDay(n: number) {
    setForm(f => ({ ...f, work_days: f.work_days.includes(n) ? f.work_days.filter(d => d !== n) : [...f.work_days, n].sort() }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (form.name.trim().length < 2) { setError('Dê um nome à jornada.'); return }
    if (form.work_days.length === 0) { setError('Escolha pelo menos um dia da semana.'); return }
    setSaving(true)
    try {
      const body = JSON.stringify({ ...form, name: form.name.trim(), break_start: noBreak ? null : form.break_start, break_end: noBreak ? null : form.break_end })
      if (schedule === 'new') await apiFetch('/api/schedules', { method: 'POST', body })
      else await apiFetch(`/api/schedules/${(schedule as Schedule).id}`, { method: 'PATCH', body })
      toast({ title: schedule === 'new' ? 'Jornada criada' : 'Jornada salva' })
      onSaved(); onClose()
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
      title={schedule === 'new' ? 'Nova jornada' : 'Editar jornada'}
      description="Vale para todos que usam esta jornada, a partir de agora."
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit" form="schedule-form" loading={saving}>Salvar</Button></>}
    >
      <form id="schedule-form" onSubmit={submit} noValidate className="space-y-4">
        {error && <p role="alert" className="rounded-sm bg-danger-soft px-3 py-2 text-sm text-danger-soft-fg">{error}</p>}
        <Field label="Nome" required><Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex.: Comercial, Campo, Meio período" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Entrada"><Input type="time" value={form.entry_time} onChange={e => setForm(f => ({ ...f, entry_time: e.target.value }))} /></Field>
          <Field label="Saída"><Input type="time" value={form.exit_time} onChange={e => setForm(f => ({ ...f, exit_time: e.target.value }))} /></Field>
        </div>
        <label className="flex min-h-[44px] items-center gap-3 text-sm text-fg">
          <input type="checkbox" checked={noBreak} onChange={e => setNoBreak(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--primary))]" />
          Sem intervalo
        </label>
        {!noBreak && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início do intervalo"><Input type="time" value={form.break_start} onChange={e => setForm(f => ({ ...f, break_start: e.target.value }))} /></Field>
            <Field label="Fim do intervalo"><Input type="time" value={form.break_end} onChange={e => setForm(f => ({ ...f, break_end: e.target.value }))} /></Field>
          </div>
        )}
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-fg">Dias de trabalho</legend>
          <div className="flex flex-wrap gap-2">
            {WEEK.map(w => (
              <button
                key={w.n}
                type="button"
                aria-pressed={form.work_days.includes(w.n)}
                onClick={() => toggleDay(w.n)}
                className={clsx('h-11 min-w-[48px] rounded-sm border px-3 text-sm font-medium transition-colors', form.work_days.includes(w.n) ? 'border-transparent bg-primary text-primary-fg' : 'bg-surface text-muted hover:bg-surface-2')}
              >
                {w.short}
              </button>
            ))}
          </div>
        </fieldset>
        <p className="rounded-sm bg-surface-2 px-3 py-2 text-sm text-fg">
          Total: <strong>{daily > 0 ? hm(daily) : '—'}</strong> por dia · <strong>{daily > 0 ? hm(daily * form.work_days.length) : '—'}</strong> por semana
          {daily * form.work_days.length > 44 && <span className="block text-xs text-danger">Acima de 44h semanais (limite da CLT sem horas extras).</span>}
        </p>
      </form>
    </Dialog>
  )
}
