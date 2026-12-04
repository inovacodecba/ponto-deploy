'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { clsx } from 'clsx'
import { AlertTriangle, ArrowRight, Clock, Coffee, LogIn, LogOut, MapPin, RefreshCw, SearchX, Undo2, UserCheck, type LucideIcon } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { normalize, usePersistentState } from '@/lib/hooks'
import { formatTime, plural, todayLabel } from '@/lib/format'
import { useEnterOnce } from '@/lib/motion'
import type { TimeRecord } from '@/types'
import {
  Avatar, Badge, Button, Card, Chip, ChipRow, EmptyState, IconButton, ListSkeleton,
  SearchInput, ViewOptions, buttonClasses, type Tone,
} from '@/components/ui'

type Filter = 'all' | 'entry' | 'exit' | 'break' | 'suspicious'
type View = { summary: boolean; department: boolean; location: boolean }

const PUNCH: Record<TimeRecord['punch_type'], { label: string; tone: Tone; icon: LucideIcon }> = {
  entry:       { label: 'Entrada',   tone: 'success', icon: LogIn },
  exit:        { label: 'Saída',     tone: 'neutral', icon: LogOut },
  break_start: { label: 'Intervalo', tone: 'warning', icon: Coffee },
  break_end:   { label: 'Retorno',   tone: 'primary', icon: Undo2 },
  auto:        { label: 'Ponto',     tone: 'neutral', icon: Clock },
}

const matchesFilter = (r: TimeRecord, f: Filter) =>
  f === 'all' ||
  (f === 'suspicious' && r.status === 'suspicious') ||
  (f === 'break' && (r.punch_type === 'break_start' || r.punch_type === 'break_end')) ||
  r.punch_type === f

export default function DashboardPage() {
  const [records, setRecords]       = useState<TimeRecord[] | null>(null)
  const [error, setError]           = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null)
  const [pending, setPending]       = useState(0)
  const [teamSize, setTeamSize]     = useState<number | null>(null)
  const [query, setQuery]           = useState('')
  const [filter, setFilter]         = useState<Filter>('all')
  const [firstName, setFirstName] = useState('')
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) return
      const { data } = await supabase.from('employees').select('name').eq('id', session.user.id).maybeSingle()
      const name = data?.name ?? (session.user.user_metadata?.name as string | undefined) ?? ''
      setFirstName(name.split(' ')[0] ?? '')
    })
  }, [])
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'

  const [view, setView] = usePersistentState<View>('dashboard-view', { summary: true, department: true, location: true })

  const load = useCallback(async () => {
    setRefreshing(true)
    try {
      const start = new Date(); start.setHours(0, 0, 0, 0)
      const [rec, adj, just, team] = await Promise.all([
        supabase
          .from('time_records')
          .select('*, employees(name, department), locations(name)')
          .gte('recorded_at', start.toISOString())
          .order('recorded_at', { ascending: false })
          .limit(300),
        supabase.from('time_adjustments').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('justifications').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('employees').select('id', { count: 'exact', head: true }).eq('is_active', true).eq('tracks_time', true).eq('company_id', (await supabase.rpc('my_company_id')).data),
      ])
      if (rec.error) throw rec.error
      setRecords(rec.data as TimeRecord[])
      setPending((adj.count ?? 0) + (just.count ?? 0))
      setTeamSize(team.count ?? null)
      setError(false)
      setLastUpdate(new Date())
    } catch {
      setError(true)
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    load()
    const refreshIfVisible = () => { if (document.visibilityState === 'visible') load() }
    const timer = setInterval(refreshIfVisible, 30_000)
    document.addEventListener('visibilitychange', refreshIfVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refreshIfVisible) }
  }, [load])

  const stats = useMemo(() => {
    const list = records ?? []
    // Lista vem da mais recente para a mais antiga: a primeira de cada pessoa é a última batida dela
    const latest = new Map<string, TimeRecord>()
    for (const r of list) if (!latest.has(r.employee_id)) latest.set(r.employee_id, r)
    return {
      present:    Array.from(latest.values()).filter(r => r.punch_type !== 'exit').length,
      suspicious: list.filter(r => r.status === 'suspicious').length,
      total:      list.length,
    }
  }, [records])

  const counts = useMemo(() => {
    const list = records ?? []
    const c = { all: list.length, entry: 0, exit: 0, break: 0, suspicious: 0 } as Record<Filter, number>
    for (const r of list) for (const f of ['entry', 'exit', 'break', 'suspicious'] as Filter[]) if (matchesFilter(r, f)) c[f]++
    return c
  }, [records])

  const visible = useMemo(() => {
    const q = normalize(query)
    return (records ?? []).filter(r => matchesFilter(r, filter) && (!q || normalize(r.employees?.name).includes(q)))
  }, [records, filter, query])

  const enter = useEnterOnce()

  const filtersActive = filter !== 'all' || query !== ''

  return (
    <>
      <motion.section
        initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.2, 0.8, 0.2, 1] } }}
        className="relative mb-4 overflow-hidden rounded-xl border bg-surface p-5 shadow-sm sm:mb-6 sm:p-7"
        aria-labelledby="hello-title"
      >
        <div className="relative z-[1] max-w-[64%] sm:max-w-[58%]">
          <p className="text-sm font-medium text-muted">{todayLabel()}</p>
          <h1 id="hello-title" className="mt-1 text-2xl font-bold tracking-tight text-fg sm:text-3xl">{firstName ? `${greeting}, ${firstName}!` : 'Painel do dia'}</h1>
          <p className="mt-2 text-sm text-muted sm:text-base">
            {!records ? 'Carregando o resumo do dia…' : (
              <>
                <strong className="text-fg">{stats.present}{teamSize ? ` de ${teamSize}` : ''}</strong> {stats.present === 1 ? 'pessoa presente' : 'pessoas presentes'} agora
                {pending > 0 && <> · <strong className="text-fg">{plural(pending, 'pedido', 'pedidos')}</strong> esperando sua análise</>}
                {stats.suspicious > 0 && <> · <strong className="text-warning-soft-fg">{plural(stats.suspicious, 'batida suspeita', 'batidas suspeitas')}</strong></>}
                {pending === 0 && stats.suspicious === 0 && <>. Tudo em ordem por aqui.</>}
              </>
            )}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {pending > 0 && (
              <Link href="/adjustments" className={buttonClasses('primary', 'sm')}>
                Revisar pedidos <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            )}
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={load} disabled={refreshing} className={refreshing ? '[&>svg]:animate-spin' : undefined}>
              Atualizar
            </Button>
          </div>
        </div>
        <img src="/mascote/mascote-1-v2.webp" alt="" aria-hidden className="pointer-events-none absolute -right-2 top-3 w-[38%] max-w-[230px] sm:right-6" />
      </motion.section>

      {view.summary && (
        <div className="mb-4 grid grid-cols-3 gap-2 sm:mb-6 sm:gap-4">
          <StatCard label="Presentes" value={stats.present} icon={UserCheck} tone="success" loading={!records} />
          <StatCard label="Suspeitas" value={stats.suspicious} icon={AlertTriangle} tone="warning" loading={!records} />
          <StatCard label="Batidas hoje" value={stats.total} icon={Clock} tone="primary" loading={!records} />
        </div>
      )}

      <Card as="section" aria-labelledby="feed-title">
        <div className="space-y-3 border-b p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="feed-title" className="font-semibold text-fg">Batidas de hoje</h2>
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <span className="h-2 w-2 animate-pulse rounded-full bg-success" aria-hidden />
              {lastUpdate ? `Atualizado às ${formatTime(lastUpdate.toISOString())}` : 'Ao vivo'}
            </span>
          </div>
          <div className="flex gap-2">
            <SearchInput value={query} onChange={setQuery} placeholder="Buscar funcionário" label="Buscar funcionário" />
            <ViewOptions
              value={view}
              onChange={setView}
              options={[
                { key: 'summary',    label: 'Resumo do dia',  description: 'Presentes, suspeitas e total' },
                { key: 'department', label: 'Departamento' },
                { key: 'location',   label: 'Local da batida' },
              ]}
            />
          </div>
          <ChipRow label="Filtrar batidas">
            <Chip active={filter === 'all'} count={counts.all} onClick={() => setFilter('all')}>Todas</Chip>
            <Chip active={filter === 'entry'} count={counts.entry} onClick={() => setFilter('entry')}>Entradas</Chip>
            <Chip active={filter === 'exit'} count={counts.exit} onClick={() => setFilter('exit')}>Saídas</Chip>
            <Chip active={filter === 'break'} count={counts.break} onClick={() => setFilter('break')}>Intervalos</Chip>
            <Chip active={filter === 'suspicious'} count={counts.suspicious} onClick={() => setFilter('suspicious')}>Suspeitas</Chip>
          </ChipRow>
        </div>

        {error && !records ? (
          <EmptyState
            tone="danger"
            icon={AlertTriangle}
            title="Não foi possível carregar as batidas"
            description="Verifique a internet e tente de novo."
            action={<Button variant="secondary" icon={RefreshCw} onClick={load}>Tentar de novo</Button>}
          />
        ) : !records ? (
          <ListSkeleton />
        ) : records.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="Nenhuma batida hoje ainda"
            description="As batidas aparecem aqui assim que os funcionários escanearem o QR Code de um local."
            action={<Link href="/locations" className={buttonClasses('secondary')}><MapPin className="h-4 w-4" aria-hidden />Ver locais e QR Codes</Link>}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Nada encontrado"
            description="Nenhuma batida corresponde à busca ou ao filtro escolhido."
            action={filtersActive && <Button variant="secondary" onClick={() => { setFilter('all'); setQuery('') }}>Limpar filtros</Button>}
          />
        ) : (
          <ul className="divide-y">
            {visible.map((r, i) => {
              const info = PUNCH[r.punch_type] ?? PUNCH.auto
              const details = [view.department && r.employees?.department, view.location && r.locations?.name].filter(Boolean).join(' · ')
              return (
                <motion.li key={r.id} {...enter(r.id, i)} className="flex items-center gap-3 px-4 py-3">
                  <Avatar name={r.employees?.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-fg">{r.employees?.name ?? 'Funcionário removido'}</p>
                    {(details || r.status === 'suspicious') && (
                      <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-subtle">
                        {r.status === 'suspicious' && <Badge tone="warning" icon={AlertTriangle}>Suspeita</Badge>}
                        <span className="truncate">{details}</span>
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <time dateTime={r.recorded_at} className="text-sm font-bold tabular-nums text-fg">{formatTime(r.recorded_at)}</time>
                    <Badge tone={info.tone} icon={info.icon}>{info.label}</Badge>
                  </div>
                </motion.li>
              )
            })}
          </ul>
        )}
      </Card>
    </>
  )
}

function StatCard({ label, value, icon: Icon, tone, loading }: { label: string; value: number; icon: LucideIcon; tone: 'success' | 'warning' | 'primary'; loading: boolean }) {
  return (
    <Card className="p-3 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium leading-tight text-muted sm:text-sm">{label}</p>
        <Icon
          className={clsx('hidden h-5 w-5 shrink-0 sm:block', tone === 'success' && 'text-success', tone === 'warning' && 'text-warning', tone === 'primary' && 'text-primary')}
          aria-hidden
        />
      </div>
      <p className="mt-2 text-2xl font-extrabold tabular-nums text-fg sm:text-3xl">{loading ? '–' : value}</p>
    </Card>
  )
}
