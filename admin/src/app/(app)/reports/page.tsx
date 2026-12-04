'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { clsx } from 'clsx'
import { AlertTriangle, CalendarX, ChevronLeft, ChevronRight, Download, RefreshCw, SearchX, Users } from 'lucide-react'
import { apiDownloadBlob, apiFetch } from '@/lib/api'
import { supabase } from '@/lib/supabase'
import { normalize } from '@/lib/hooks'
import { formatTime, monthKey, monthLabel, plural, shiftMonth } from '@/lib/format'
import { useEnterOnce } from '@/lib/motion'
import type { Employee } from '@/types'
import {
  Button, Card, EmptyState, Field, IconButton, ListSkeleton, PageHeader, SearchInput, Select, Skeleton, Tabs,
  buttonClasses, useToast,
} from '@/components/ui'

interface OvertimeRow {
  employee_id: string
  name: string
  department?: string
  total_worked_hours: number
  expected_hours: number
  overtime_hours: number
}

interface Mirror {
  employee: { id: string; name: string; cpf?: string; position?: string; department?: string }
  period: { month: string }
  summary: { days_worked: number; total_worked_hours: number; expected_hours: number; balance_label: string }
  days: Record<string, { records: { recorded_at: string }[]; worked_minutes: number | null }>
}

type Tab = 'overtime' | 'mirror'

const hours = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}h`

export default function ReportsPage() {
  const [tab, setTab]     = useState<Tab>('overtime')
  const [month, setMonth] = useState(monthKey())
  const current = monthKey()

  return (
    <>
      <PageHeader title="Relatórios" subtitle="Horas do mês e espelho de ponto por funcionário" />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          label="Tipo de relatório"
          value={tab}
          onChange={setTab}
          items={[{ value: 'overtime', label: 'Horas extras' }, { value: 'mirror', label: 'Espelho de ponto' }]}
        />
        <div className="flex items-center justify-between rounded-sm border bg-surface sm:justify-start">
          <IconButton icon={ChevronLeft} label="Mês anterior" onClick={() => setMonth(m => shiftMonth(m, -1))} />
          <span className="min-w-[150px] text-center text-sm font-semibold text-fg" aria-live="polite">{monthLabel(month)}</span>
          <IconButton icon={ChevronRight} label="Próximo mês" onClick={() => setMonth(m => shiftMonth(m, 1))} disabled={month >= current} />
        </div>
      </div>

      {tab === 'overtime' ? <OvertimeReport month={month} /> : <MirrorReport month={month} />}
    </>
  )
}

/* ---------------- Horas extras ---------------- */

function OvertimeReport({ month }: { month: string }) {
  const [rows, setRows]   = useState<OvertimeRow[] | null>(null)
  const [error, setError] = useState<string | false>(false)
  const [query, setQuery] = useState('')
  const enterRow  = useEnterOnce()
  const enterItem = useEnterOnce()

  const load = useCallback(async () => {
    setRows(null)
    setError(false)
    try {
      const data = await apiFetch<{ employees: OvertimeRow[] }>(`/api/reports/overtime?month=${month}`)
      setRows(data.employees)
    } catch (err) {
      setError((err as Error).message || 'erro desconhecido')
    }
  }, [month])

  useEffect(() => { load() }, [load])

  const visible = useMemo(() => {
    const q = normalize(query)
    return (rows ?? []).filter(r => !q || normalize(r.name).includes(q) || normalize(r.department).includes(q))
  }, [rows, query])

  const withOvertime = (rows ?? []).filter(r => r.overtime_hours > 0).length

  if (error) {
    return (
      <Card>
        <EmptyState tone="danger" icon={AlertTriangle} title="Não foi possível carregar o relatório" description={`Detalhe: ${error}`} action={<Button variant="secondary" icon={RefreshCw} onClick={load}>Tentar de novo</Button>} />
      </Card>
    )
  }

  return (
    <div className="space-y-3">
      {rows && rows.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput value={query} onChange={setQuery} placeholder="Buscar funcionário" label="Buscar no relatório" />
          <p className="text-sm text-muted sm:shrink-0">{plural(withOvertime, 'pessoa com hora extra', 'pessoas com hora extra')}</p>
        </div>
      )}
      <Card className="overflow-hidden">
        {!rows ? (
          <ListSkeleton />
        ) : rows.length === 0 ? (
          <EmptyState icon={CalendarX} title={`Sem dados em ${monthLabel(month).toLowerCase()}`} description="O relatório aparece quando houver batidas registradas no mês." />
        ) : visible.length === 0 ? (
          <EmptyState icon={SearchX} title="Nada encontrado" action={<Button variant="secondary" onClick={() => setQuery('')}>Limpar busca</Button>} />
        ) : (
          <>
            <table className="hidden w-full text-sm md:table">
              <thead>
                <tr className="border-b bg-surface-2 text-xs font-semibold uppercase tracking-wide text-subtle">
                  <th className="px-4 py-3 text-left">Funcionário</th>
                  <th className="px-4 py-3 text-right">Trabalhadas</th>
                  <th className="px-4 py-3 text-right">Previstas</th>
                  <th className="px-4 py-3 text-right">Horas extras</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((r, i) => (
                  <motion.tr key={r.employee_id} {...enterRow(r.employee_id, i)}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-fg">{r.name}</p>
                      <p className="text-xs text-subtle">{r.department || '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-fg">{hours(r.total_worked_hours)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-muted">{hours(r.expected_hours)}</td>
                    <td className="px-4 py-3 text-right"><OvertimeValue value={r.overtime_hours} /></td>
                  </motion.tr>
                ))}
              </tbody>
            </table>

            <ul className="divide-y md:hidden">
              {visible.map((r, i) => (
                <motion.li key={r.employee_id} {...enterItem(r.employee_id, i)} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-fg">{r.name}</p>
                    <p className="text-xs tabular-nums text-subtle">
                      {hours(r.total_worked_hours)} de {hours(r.expected_hours)}{r.department ? ` · ${r.department}` : ''}
                    </p>
                  </div>
                  <OvertimeValue value={r.overtime_hours} />
                </motion.li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  )
}

function OvertimeValue({ value }: { value: number }) {
  if (value <= 0) return <span className="text-sm text-subtle">—</span>
  return <span className="rounded-full bg-warning-soft px-2.5 py-1 text-sm font-bold tabular-nums text-warning-soft-fg">+{hours(value)}</span>
}

/* ---------------- Espelho de ponto ---------------- */

function MirrorReport({ month }: { month: string }) {
  const [employees, setEmployees] = useState<Pick<Employee, 'id' | 'name'>[] | null>(null)
  const [empId, setEmpId]   = useState('')
  const [mirror, setMirror] = useState<Mirror | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError]   = useState<string | false>(false)
  const [downloading, setDownloading] = useState(false)
  const toast = useToast()

  useEffect(() => {
    supabase.from('employees').select('id, name').eq('is_active', true).eq('tracks_time', true).order('name').then(({ data, error }) => {
      if (error) { setError(error.message); setEmployees([]); return }
      setEmployees(data ?? [])
      if (data?.[0]) setEmpId(id => id || data[0].id)
    })
  }, [])

  const load = useCallback(async () => {
    if (!empId) return
    setLoading(true)
    setError(false)
    try {
      setMirror(await apiFetch<Mirror>(`/api/reports/mirror?employee_id=${empId}&month=${month}`))
    } catch (err) {
      setMirror(null)
      setError((err as Error).message || 'erro desconhecido')
    } finally {
      setLoading(false)
    }
  }, [empId, month])

  useEffect(() => { load() }, [load])

  async function downloadPdf() {
    setDownloading(true)
    try {
      const { blob, filename } = await apiDownloadBlob(`/api/reports/mirror/pdf?employee_id=${empId}&month=${month}`)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast({ title: 'PDF baixado', description: filename })
    } catch (err) {
      toast({ tone: 'error', title: 'Não foi possível gerar o PDF', description: (err as Error).message })
    } finally {
      setDownloading(false)
    }
  }

  if (employees && employees.length === 0 && !error) {
    return (
      <Card>
        <EmptyState icon={Users} title="Nenhum funcionário ativo" description="Cadastre a equipe para gerar o espelho de ponto." action={<Link href="/employees" className={buttonClasses('secondary')}>Ir para Equipe</Link>} />
      </Card>
    )
  }

  const days = mirror ? Object.entries(mirror.days).sort(([a], [b]) => a.localeCompare(b)) : []
  const balance = mirror?.summary.balance_label ?? ''

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field label="Funcionário" className="flex-1 sm:max-w-sm">
          <Select value={empId} onChange={e => setEmpId(e.target.value)} disabled={!employees}>
            {(employees ?? []).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
          </Select>
        </Field>
        <Button icon={Download} loading={downloading} disabled={!empId || !mirror} onClick={downloadPdf}>Baixar PDF</Button>
      </div>

      {error ? (
        <Card>
          <EmptyState tone="danger" icon={AlertTriangle} title="Não foi possível carregar o espelho" description={`Detalhe: ${error}`} action={<Button variant="secondary" icon={RefreshCw} onClick={load}>Tentar de novo</Button>} />
        </Card>
      ) : loading || !mirror ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          {[0, 1, 2, 3].map(i => <Card key={i} className="space-y-2 p-4"><Skeleton className="h-3 w-2/3" /><Skeleton className="h-7 w-1/2" /></Card>)}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            <Summary label="Dias trabalhados" value={String(mirror.summary.days_worked)} />
            <Summary label="Horas trabalhadas" value={hours(mirror.summary.total_worked_hours)} />
            <Summary label="Horas previstas" value={hours(mirror.summary.expected_hours)} />
            <Summary
              label="Saldo do mês"
              value={balance.replace('.', ',')}
              className={balance.startsWith('+') ? 'text-success' : balance.startsWith('-') ? 'text-danger' : undefined}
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
                {days.map(([date, day]) => {
                  const label = new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })
                  return (
                    <li key={date} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-4 py-3 text-sm md:grid-cols-[180px_1fr_100px] md:items-center">
                      <span className="font-medium capitalize text-fg">{label}</span>
                      <span className="text-right font-semibold tabular-nums text-fg md:order-last">
                        {day.worked_minutes ? hours(day.worked_minutes / 60) : '—'}
                      </span>
                      <span className="col-span-2 tabular-nums text-muted md:col-span-1">
                        {day.records.map(r => formatTime(r.recorded_at)).join('  ·  ') || 'Sem batidas'}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  )
}

function Summary({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <Card className="p-3 sm:p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={clsx('mt-1 text-xl font-extrabold tabular-nums sm:text-2xl', className ?? 'text-fg')}>{value}</p>
    </Card>
  )
}
