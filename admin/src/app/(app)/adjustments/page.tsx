'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, ArrowRight, Check, CheckCheck, Inbox, RefreshCw, SearchX, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { normalize } from '@/lib/hooks'
import { formatDateTime } from '@/lib/format'
import { ease, useEnterOnce } from '@/lib/motion'
import type { TimeAdjustment } from '@/types'
import { PENDING_CHANGED } from '@/components/layout/AppShell'
import { JustificationsReview } from './justifications'
import {
  Avatar, Badge, Button, Card, EmptyState, Field, ListSkeleton, PageHeader, SearchInput, Tabs, Textarea,
  useConfirm, useToast, type Tone,
} from '@/components/ui'

type Status = TimeAdjustment['status']

const STATUS: Record<Status, { tab: string; label: string; tone: Tone }> = {
  pending:  { tab: 'Pendentes', label: 'Pendente', tone: 'warning' },
  approved: { tab: 'Aprovados', label: 'Aprovado', tone: 'success' },
  rejected: { tab: 'Recusados', label: 'Recusado', tone: 'danger' },
}

const TYPE: Record<TimeAdjustment['adjustment_type'], string> = {
  correction: 'Correção de horário',
  addition:   'Batida esquecida',
  removal:    'Remover batida',
}

export default function AdjustmentsPage() {
  const [mode, setMode] = useState<'adjustments' | 'justifications'>('adjustments')
  const [justPending, setJustPending] = useState<number | undefined>()

  useEffect(() => {
    supabase.from('justifications').select('id', { count: 'exact', head: true }).eq('status', 'pending')
      .then(({ count }) => setJustPending(count ?? 0))
  }, [mode])

  return (
    <>
      <PageHeader title="Ajustes e justificativas" subtitle="Pedidos enviados pelos funcionários" />
      <Tabs
        className="mb-4"
        label="Tipo de pedido"
        value={mode}
        onChange={setMode}
        items={[
          { value: 'adjustments', label: 'Correções de ponto' },
          { value: 'justifications', label: 'Justificativas', count: justPending },
        ]}
      />
      {mode === 'adjustments' ? <AdjustmentsList /> : <JustificationsReview onChanged={() => setMode(m => m)} />}
    </>
  )
}

function AdjustmentsList() {
  const [status, setStatus] = useState<Status>('pending')
  const [list, setList]     = useState<TimeAdjustment[] | null>(null)
  const [error, setError]   = useState(false)
  const [counts, setCounts] = useState<Partial<Record<Status, number>>>({})
  const [query, setQuery]   = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const confirm = useConfirm()
  const toast   = useToast()
  const enter   = useEnterOnce()

  const loadCounts = useCallback(async () => {
    const entries = await Promise.all(
      (Object.keys(STATUS) as Status[]).map(async s => {
        const { count } = await supabase.from('time_adjustments').select('id', { count: 'exact', head: true }).eq('status', s)
        return [s, count ?? 0] as const
      }),
    )
    setCounts(Object.fromEntries(entries))
  }, [])

  const loadList = useCallback(async (s: Status) => {
    setList(null)
    setError(false)
    const { data, error } = await supabase
      .from('time_adjustments')
      .select('*, employees!time_adjustments_employee_id_fkey(name, department)')
      .eq('status', s)
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) setError(true)
    else setList(data as TimeAdjustment[])
  }, [])

  useEffect(() => { loadCounts() }, [loadCounts])
  useEffect(() => { loadList(status) }, [status, loadList])

  const visible = useMemo(() => {
    const q = normalize(query)
    return (list ?? []).filter(a => !q || normalize(a.employees?.name).includes(q))
  }, [list, query])

  async function review(adj: TimeAdjustment, decision: 'approved' | 'rejected', note: string) {
    const name = adj.employees?.name ?? 'funcionário'
    const approve = decision === 'approved'
    const ok = await confirm({
      title: approve ? 'Aprovar este ajuste?' : 'Recusar este ajuste?',
      description: (
        <>
          <strong className="text-fg">{name}</strong> — {TYPE[adj.adjustment_type].toLowerCase()} para{' '}
          <strong className="text-fg">{formatDateTime(adj.requested_time)}</strong>.
          {approve ? ' O espelho de ponto passa a considerar esse horário.' : ' O funcionário verá que o pedido foi recusado.'}
        </>
      ),
      confirmLabel: approve ? 'Aprovar' : 'Recusar',
      tone: approve ? 'success' : 'danger',
    })
    if (!ok) return

    setBusyId(adj.id)
    const { data: { session } } = await supabase.auth.getSession()
    const { data, error } = await supabase
      .from('time_adjustments')
      .update({ status: decision, review_note: note.trim() || null, reviewed_at: new Date().toISOString(), reviewed_by: session?.user.id ?? null })
      .eq('id', adj.id)
      .select('id')
    setBusyId(null)

    // Sem erro mas sem linha alterada = sem permissão (RLS) ou já revisado por outra pessoa
    if (error || !data?.length) {
      toast({ tone: 'error', title: 'Não foi possível salvar', description: 'Atualize a página e tente de novo.' })
      return
    }
    toast({ title: approve ? 'Ajuste aprovado' : 'Ajuste recusado', description: name })
    window.dispatchEvent(new Event(PENDING_CHANGED))
    setList(l => l?.filter(a => a.id !== adj.id) ?? l)
    setCounts(c => ({ ...c, pending: Math.max(0, (c.pending ?? 1) - 1), [decision]: (c[decision] ?? 0) + 1 }))
  }

  return (
    <>

      <div className="mb-4 space-y-3">
        <Tabs
          label="Situação dos ajustes"
          value={status}
          onChange={s => { setStatus(s); setQuery('') }}
          items={(Object.keys(STATUS) as Status[]).map(s => ({ value: s, label: STATUS[s].tab, count: counts[s] }))}
        />
        {(list?.length ?? 0) > 3 && (
          <SearchInput value={query} onChange={setQuery} placeholder="Buscar funcionário" label="Buscar funcionário" />
        )}
      </div>

      {error ? (
        <Card>
          <EmptyState
            tone="danger"
            icon={AlertTriangle}
            title="Não foi possível carregar os ajustes"
            description="Verifique a internet e tente de novo."
            action={<Button variant="secondary" icon={RefreshCw} onClick={() => loadList(status)}>Tentar de novo</Button>}
          />
        </Card>
      ) : !list ? (
        <Card><ListSkeleton rows={3} /></Card>
      ) : list.length === 0 ? (
        <Card>
          {status === 'pending' ? (
            <EmptyState icon={CheckCheck} title="Tudo em dia!" description="Nenhum ajuste aguardando análise. Quando um funcionário pedir correção pelo app, o pedido aparece aqui." />
          ) : (
            <EmptyState icon={Inbox} title={`Nenhum ajuste ${STATUS[status].label.toLowerCase()}`} description="Os pedidos que você analisar ficam guardados nesta aba." />
          )}
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState icon={SearchX} title="Nada encontrado" description={`Nenhum pedido de "${query}".`} action={<Button variant="secondary" onClick={() => setQuery('')}>Limpar busca</Button>} />
        </Card>
      ) : (
        <ul className="space-y-3" key={status}>
          <AnimatePresence>
            {visible.map((adj, i) => (
              <motion.li
                key={adj.id}
                layout
                {...enter(adj.id, i)}
                exit={{ opacity: 0, x: 40, transition: { duration: 0.22, ease } }}
              >
                <AdjustmentCard adjustment={adj} busy={busyId === adj.id} onReview={(d, note) => review(adj, d, note)} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </>
  )
}

function AdjustmentCard({ adjustment: adj, busy, onReview }: {
  adjustment: TimeAdjustment
  busy: boolean
  onReview: (d: 'approved' | 'rejected', note: string) => void
}) {
  const [note, setNote] = useState('')
  const status = STATUS[adj.status]

  return (
    <Card as="article" className="p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <Avatar name={adj.employees?.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-fg">{adj.employees?.name ?? 'Funcionário removido'}</p>
          <p className="truncate text-sm text-subtle">{adj.employees?.department ?? 'Sem departamento'}</p>
        </div>
        {adj.status !== 'pending' && <Badge tone={status.tone}>{status.label}</Badge>}
      </div>

      <div className="mt-4 rounded-sm bg-surface-2 p-3 text-sm">
        <p className="mb-2 font-medium text-fg">{TYPE[adj.adjustment_type]}</p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
          {adj.original_time && adj.adjustment_type !== 'removal' && (
            <>
              <span className="text-muted line-through decoration-subtle">{formatDateTime(adj.original_time)}</span>
              <ArrowRight className="h-4 w-4 text-subtle" aria-label="para" />
            </>
          )}
          <span className={adj.adjustment_type === 'removal' ? 'font-semibold text-danger' : 'font-semibold text-primary'}>
            {formatDateTime(adj.adjustment_type === 'removal' ? adj.original_time ?? adj.requested_time : adj.requested_time)}
          </span>
        </div>
        <p className="mt-3 text-muted">
          <span className="sr-only">Motivo: </span>“{adj.reason}”
        </p>
        {adj.review_note && (
          <p className="mt-2 border-t pt-2 text-muted">
            <span className="font-medium text-fg">Sua observação:</span> {adj.review_note}
          </p>
        )}
      </div>

      {adj.status === 'pending' && (
        <div className="mt-4 space-y-3">
          <Field label="Observação para o funcionário" hint="Opcional">
            <Textarea rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="Ex.: atestado conferido" />
          </Field>
          <div className="flex gap-2">
            <Button variant="danger-soft" icon={X} className="flex-1" disabled={busy} onClick={() => onReview('rejected', note)}>
              Recusar
            </Button>
            <Button variant="success" icon={Check} className="flex-1" loading={busy} onClick={() => onReview('approved', note)}>
              Aprovar
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
