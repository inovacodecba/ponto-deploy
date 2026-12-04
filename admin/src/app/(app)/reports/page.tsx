'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { clsx } from 'clsx'
import { AlertTriangle, CalendarX, ChevronLeft, ChevronRight, ChevronRight as Go, Download, RefreshCw, SearchX, Users } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { normalize } from '@/lib/hooks'
import { formatTime, monthKey, monthLabel, plural, shiftMonth } from '@/lib/format'
import { useEnterOnce } from '@/lib/motion'
import { downloadMirrorPdf, type MirrorForPdf } from '@/lib/mirror-pdf'
import {
  Button, Card, Chip, ChipRow, EmptyState, Field, IconButton, ListSkeleton, PageHeader, SearchInput, Select, Skeleton,
  HoverArrow, buttonClasses, hoverHighlightClasses, useToast,
} from '@/components/ui'

interface Summary { days_worked: number; total_worked_hours: number; expected_hours: number; balance_hours: number | null }
interface TeamRow { employee: { id: string; name: string; cpf?: string | null; position?: string | null; department?: string | null }; schedule: MirrorForPdf['schedule']; summary: Summary }
interface Mirror extends TeamRow {
  days: Record<string, { records: { recorded_at: string; adjusted?: boolean }[]; worked_minutes: number | null }>
}

type BalanceFilter = 'all' | 'overtime' | 'deficit'
const ALL = 'all'

const hm = (hours: number) => {
  const total = Math.round(Math.abs(hours) * 60)
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, '0')}`
}

export default function ReportsPage() {
  const [month, setMonth]     = useState(monthKey())
  const [team, setTeam]       = useState<TeamRow[] | null>(null)
  const [teamError, setTeamError] = useState<string | false>(false)
  const [empId, setEmpId]     = useState<string>(ALL)
  const [company, setCompany] = useState('')
  const [downloading, setDownloading] = useState(false)
  const toast = useToast()
  const current = monthKey()

  const loadTeam = useCallback(async () => {
    setTeam(null); setTeamError(false)
    try {
      const data = await apiFetch<{ employees: TeamRow[] }>(`/api/reports/team?month=${month}`)
      setTeam(data.employees)
    } catch (err) {
      setTeamError((err as Error).message)
    }
  }, [month])

  useEffect(() => { loadTeam() }, [loadTeam])
  useEffect(() => {
    apiFetch<{ name: string }>('/api/company/settings').then(c => setCompany(c.name)).catch(() => {})
  }, [])

  async function downloadPdf() {
    setDownloading(true)
    try {
      if (empId === ALL) {
        const data = await apiFetch<{ employees: Mirror[] }>(`/api/reports/team?month=${month}&details=1`)
        if (!data.employees.length) throw new Error('Nenhum funcionário que bate ponto nesta empresa.')
        downloadMirrorPdf({ mirrors: data.employees, month, company, teamSummary: true, filename: `espelho-ponto-equipe-${month}.pdf` })
      } else {
        const m = await apiFetch<Mirror>(`/api/reports/mirror?employee_id=${empId}&month=${month}`)
        downloadMirrorPdf({ mirrors: [m], month, company, teamSummary: false, filename: `espelho-ponto-${m.employee.name.replace(/\s+/g, '-')}-${month}.pdf` })
      }
      toast({ title: 'PDF baixado' })
    } catch (err) {
      toast({ tone: 'error', title: 'Não foi possível gerar o PDF', description: (err as Error).message })
    } finally {
      setDownloading(false)
    }
  }

  return (
    <>
      <PageHeader title="Relatórios" subtitle="Espelho de ponto e saldo de horas do mês" />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end">
        <Field label="Funcionário" className="flex-1 md:max-w-sm">
          <Select value={empId} onChange={e => setEmpId(e.target.value)}>
            <option value={ALL}>Todos os funcionários</option>
            {(team ?? []).map(r => <option key={r.employee.id} value={r.employee.id}>{r.employee.name}</option>)}
          </Select>
        </Field>
        <div className="flex items-center justify-between rounded-sm border bg-surface md:justify-start">
          <IconButton icon={ChevronLeft} label="Mês anterior" onClick={() => setMonth(m => shiftMonth(m, -1))} />
          <span className="min-w-[150px] text-center text-sm font-semibold text-fg" aria-live="polite">{monthLabel(month)}</span>
          <IconButton icon={ChevronRight} label="Próximo mês" onClick={() => setMonth(m => shiftMonth(m, 1))} disabled={month >= current} />
        </div>
        <Button icon={Download} loading={downloading} disabled={!team?.length} onClick={downloadPdf} className="md:ml-auto">
          {empId === ALL ? 'Baixar PDF da equipe' : 'Baixar PDF'}
        </Button>
      </div>

      {empId === ALL
        ? <TeamView month={month} team={team} error={teamError} onRetry={loadTeam} onOpen={setEmpId} />
        : <MirrorView month={month} employeeId={empId} />}
    </>
  )
}

/* ---------------- Todos os funcionários ---------------- */

function TeamView({ month, team, error, onRetry, onOpen }: {
  month: string
  team: TeamRow[] | null
  error: string | false
  onRetry: () => void
  onOpen: (id: string) => void
}) {
  const [filter, setFilter] = useState<BalanceFilter>('all')
  const [query, setQuery]   = useState('')
  const enterRow  = useEnterOnce()
  const enterItem = useEnterOnce()

  const counts = useMemo(() => {
    const list = team ?? []
    return {
      all: list.length,
      overtime: list.filter(r => (r.summary.balance_hours ?? 0) > 0).length,
      deficit: list.filter(r => (r.summary.balance_hours ?? 0) < 0).length,
    }
  }, [team])

  const visible = useMemo(() => {
    const q = normalize(query)
    return (team ?? []).filter(r => {
      const b = r.summary.balance_hours ?? 0
      return (filter === 'all' || (filter === 'overtime' ? b > 0 : b < 0))
        && (!q || normalize(r.employee.name).includes(q) || normalize(r.employee.department).includes(q))
    })
  }, [team, filter, query])

  if (error) {
    return (
      <Card>
        <EmptyState tone="danger" icon={AlertTriangle} title="Não foi possível carregar o relatório" description={`Detalhe: ${error}`} action={<Button variant="secondary" icon={RefreshCw} onClick={onRetry}>Tentar de novo</Button>} />
      </Card>
    )
  }

  if (team && team.length === 0) {
    return (
      <Card>
        <EmptyState icon={Users} title="Nenhum funcionário que bate ponto" description="Cadastre a equipe para ver o espelho de ponto." action={<Link href="/employees" className={buttonClasses('secondary')}>Ir para Equipe</Link>} />
      </Card>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput value={query} onChange={setQuery} placeholder="Buscar funcionário" label="Buscar no relatório" />
      </div>
      <ChipRow label="Filtrar por saldo">
        <Chip active={filter === 'all'} count={counts.all} onClick={() => setFilter('all')}>Todos</Chip>
        <Chip active={filter === 'overtime'} count={counts.overtime} onClick={() => setFilter('overtime')}>Com horas extras</Chip>
        <Chip active={filter === 'deficit'} count={counts.deficit} onClick={() => setFilter('deficit')}>Devendo horas</Chip>
      </ChipRow>

      <Card className="overflow-hidden">
        {!team ? (
          <ListSkeleton />
        ) : visible.length === 0 ? (
          <EmptyState icon={SearchX} title="Ninguém neste filtro" description={`Em ${monthLabel(month).toLowerCase()}.`} action={<Button variant="secondary" onClick={() => { setFilter('all'); setQuery('') }}>Ver todos</Button>} />
        ) : (
          <>
            <table className="hidden w-full text-sm md:table">
              <thead>
                <tr className="border-b bg-surface-2 text-xs font-semibold uppercase tracking-wide text-subtle">
                  <th className="px-4 py-3 text-left">Funcionário</th>
                  <th className="px-4 py-3 text-right">Dias</th>
                  <th className="px-4 py-3 text-right">Trabalhadas</th>
                  <th className="px-4 py-3 text-right">Previstas</th>
                  <th className="px-4 py-3 text-right">Saldo</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((r, i) => (
                  <motion.tr key={r.employee.id} {...enterRow(r.employee.id, i)} onClick={() => onOpen(r.employee.id)} className="cursor-pointer transition-colors hover:bg-surface-2/60">
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => onOpen(r.employee.id)} className={`${hoverHighlightClasses} min-h-[44px] text-left font-medium text-fg`}>{r.employee.name}<HoverArrow /></button>
                      <p className="text-xs text-subtle">{r.employee.department || '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted">{r.summary.days_worked}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-fg">{hm(r.summary.total_worked_hours)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted">{hm(r.summary.expected_hours)}</td>
                    <td className="px-4 py-3 text-right"><BalanceValue value={r.summary.balance_hours ?? 0} /></td>
                    <td className="pr-3 text-subtle"><Go className="h-4 w-4" aria-hidden /></td>
                  </motion.tr>
                ))}
              </tbody>
            </table>

            <ul className="divide-y md:hidden">
              {visible.map((r, i) => (
                <motion.li key={r.employee.id} {...enterItem(r.employee.id, i)}>
                  <button type="button" onClick={() => onOpen(r.employee.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-fg">{r.employee.name}</span>
                      <span className="block text-xs tabular-nums text-subtle">{hm(r.summary.total_worked_hours)} de {hm(r.summary.expected_hours)} · {plural(r.summary.days_worked, 'dia', 'dias')}</span>
                    </span>
                    <BalanceValue value={r.summary.balance_hours ?? 0} />
                  </button>
                </motion.li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  )
}

function BalanceValue({ value }: { value: number }) {
  if (value === 0) return <span className="text-sm text-subtle">0h00</span>
  return (
    <span className={clsx('rounded-full px-2.5 py-1 text-sm font-bold tabular-nums', value > 0 ? 'bg-success-soft text-success-soft-fg' : 'bg-danger-soft text-danger-soft-fg')}>
      {value > 0 ? '+' : '−'}{hm(value)}
    </span>
  )
}

/* ---------------- Um funcionário ---------------- */

function MirrorView({ month, employeeId }: { month: string; employeeId: string }) {
  const [mirror, setMirror] = useState<Mirror | null>(null)
  const [error, setError]   = useState<string | false>(false)

  const load = useCallback(async () => {
    setMirror(null); setError(false)
    try {
      setMirror(await apiFetch<Mirror>(`/api/reports/mirror?employee_id=${employeeId}&month=${month}`))
    } catch (err) {
      setError((err as Error).message || 'erro desconhecido')
    }
  }, [employeeId, month])

  useEffect(() => { load() }, [load])

  if (error) {
    return (
      <Card>
        <EmptyState tone="danger" icon={AlertTriangle} title="Não foi possível carregar o espelho" description={`Detalhe: ${error}`} action={<Button variant="secondary" icon={RefreshCw} onClick={load}>Tentar de novo</Button>} />
      </Card>
    )
  }
  if (!mirror) {
    return (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {[0, 1, 2, 3].map(i => <Card key={i} className="space-y-2 p-4"><Skeleton className="h-3 w-2/3" /><Skeleton className="h-7 w-1/2" /></Card>)}
      </div>
    )
  }

  const days = Object.entries(mirror.days).sort(([a], [b]) => a.localeCompare(b))
  const balance = mirror.summary.balance_hours ?? 0
  const adjusted = days.some(([, d]) => d.records.some(r => r.adjusted))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <SummaryBox label="Dias trabalhados" value={String(mirror.summary.days_worked)} />
        <SummaryBox label="Horas trabalhadas" value={hm(mirror.summary.total_worked_hours)} />
        <SummaryBox label="Horas previstas" value={hm(mirror.summary.expected_hours)} />
        <SummaryBox
          label={balance >= 0 ? 'Horas extras' : 'Horas devendo'}
          value={`${balance > 0 ? '+' : balance < 0 ? '−' : ''}${hm(balance)}`}
          className={balance > 0 ? 'text-success' : balance < 0 ? 'text-danger' : undefined}
        />
      </div>

      <Card className="overflow-hidden">
        {days.length === 0 ? (
          <EmptyState icon={CalendarX} title={`Nenhuma batida em ${monthLabel(month).toLowerCase()}`} />
        ) : (
          <ul className="divide-y">
            <li className="hidden grid-cols-[180px_1fr_100px] gap-4 bg-surface-2 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-subtle md:grid">
              <span>Data</span><span>Batidas</span><span className="text-right">Horas</span>
            </li>
            {days.map(([date, day]) => (
              <li key={date} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-4 py-3 text-sm md:grid-cols-[180px_1fr_100px] md:items-center">
                <span className="font-medium capitalize text-fg">
                  {new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}
                </span>
                <span className="text-right font-semibold tabular-nums text-fg md:order-last">{day.worked_minutes ? hm(day.worked_minutes / 60) : '—'}</span>
                <span className="col-span-2 tabular-nums text-muted md:col-span-1">
                  {day.records.length === 0 && <span className="font-medium text-danger">Falta</span>}
                  {day.records.map((r, i) => (
                    <span key={i} className={r.adjusted ? 'font-medium text-primary' : undefined}>
                      {i > 0 && '  ·  '}{formatTime(r.recorded_at)}{r.adjusted && '*'}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {adjusted && <p className="text-xs text-subtle">* horário de uma correção aprovada. A batida original continua guardada no sistema.</p>}
    </div>
  )
}

function SummaryBox({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <Card className="p-3 sm:p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={clsx('mt-1 text-xl font-extrabold tabular-nums sm:text-2xl', className ?? 'text-fg')}>{value}</p>
    </Card>
  )
}
