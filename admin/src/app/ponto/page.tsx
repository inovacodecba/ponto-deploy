'use client'

import { WelcomeSplash, prepareWelcome } from '@/components/layout/WelcomeSplash'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import jsQR from 'jsqr'
import { AlertTriangle, Camera, CheckCircle2, Clock, Loader2, LogIn, LogOut, MapPin, QrCode, X, XCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { apiFetch } from '@/lib/api'
import { formatTime, monthKey, monthLabel, todayLabel } from '@/lib/format'
import { spring } from '@/lib/motion'
import { Badge, Button, Card, Dialog, Field, IconButton, Input, Select, Textarea, useToast } from '@/components/ui'
import { FileText, Paperclip } from 'lucide-react'
import { JUST_STATUS, JUSTIFICATIONS_BUCKET, KIND_LABEL, formatDay, type Justification, type JustificationKind } from '@/lib/justifications'
import { Alert, AuthCard, PasswordInput } from '@/components/layout/AuthCard'
import { ChangePasswordDialog, ForcePasswordChange } from '@/components/layout/ChangePassword'
import { KeyRound } from 'lucide-react'

interface TodayRecord { id: string; recorded_at: string; punch_type: string; locations?: { name: string } | null }
interface PunchResult { success: boolean; status?: string; message: string; recordedAt?: string; locationName?: string; protocol?: string }

const PUNCH_LABEL: Record<string, string> = {
  entry: 'Entrada', exit: 'Saída', break_start: 'Saída para intervalo', break_end: 'Volta do intervalo', auto: 'Ponto',
}

export default function PontoPage() {
  const [state, setState] = useState<'loading' | 'login' | 'ready'>('loading')
  const [name, setName]   = useState('')

  const loadMe = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) { setState('login'); return }
    const { data } = await supabase.from('employees').select('name').eq('id', session.user.id).maybeSingle()
    setName((data?.name ?? session.user.user_metadata?.name ?? '').split(' ')[0])
    setState('ready')
  }, [])

  useEffect(() => { loadMe() }, [loadMe])

  if (state === 'loading') {
    return <div role="status" aria-label="Carregando" className="flex min-h-dvh items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden /></div>
  }
  if (state === 'login') return <EmployeeLogin onDone={loadMe} />
  return <><WelcomeSplash ready /><PunchHome firstName={name} onSignOut={async () => { await supabase.auth.signOut({ scope: 'local' }); setState('login') }} /></>
}

/* ---------------- Entrar ---------------- */

function EmployeeLogin({ onDone }: { onDone: () => void }) {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const [info, setInfo]         = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true); setError(''); setInfo('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) { setLoading(false); setError('E-mail ou senha incorretos.'); return }
    await prepareWelcome()
    onDone()
  }

  async function forgot() {
    if (!email.trim()) { setError('Digite seu e-mail acima para receber o link.'); return }
    setError('')
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/auth/callback` })
    if (error) setError(error.message)
    else setInfo('Enviamos um link para criar sua senha. Abra o e-mail neste celular.')
  }

  return (
    <AuthCard title="Bater ponto" subtitle="Entre com o e-mail e a senha da sua conta.">
      {error && <Alert tone="danger">{error}</Alert>}
      {info && <Alert tone="success">{info}</Alert>}
      <form onSubmit={submit} className="space-y-4">
        <Field label="E-mail">
          <Input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" required value={email} onChange={e => setEmail(e.target.value)} />
        </Field>
        <Field label="Senha">
          <PasswordInput autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" icon={LogIn} block loading={loading}>Entrar</Button>
      </form>
      <Button variant="ghost" block className="mt-2" onClick={forgot}>Esqueci ou ainda não tenho senha</Button>
    </AuthCard>
  )
}

/* ---------------- Tela principal ---------------- */

function PunchHome({ firstName, onSignOut }: { firstName: string; onSignOut: () => void }) {
  const [records, setRecords]   = useState<TodayRecord[] | null>(null)
  const [scanning, setScanning] = useState(false)
  const [sending, setSending]   = useState(false)
  const [result, setResult]     = useState<PunchResult | null>(null)
  const [monthVersion, setMonthVersion] = useState(0)
  const [pwOpen, setPwOpen] = useState(false)
  const [schedule, setSchedule] = useState<DaySchedule | null>(null)

  const loadToday = useCallback(async () => {
    try {
      const data = await apiFetch<{ records: TodayRecord[]; schedule: DaySchedule | null }>('/api/time-records/today')
      setRecords(data.records)
      setSchedule(data.schedule)
    } catch {
      setRecords([])
    }
  }, [])

  useEffect(() => { loadToday() }, [loadToday])

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'

  async function onScanned(raw: string) {
    setScanning(false)
    setSending(true)
    try {
      let payload: { locationId?: string; token?: string }
      try { payload = JSON.parse(raw) } catch { throw new Error('Este QR Code não é do Ponto Code.') }
      if (!payload.locationId || !payload.token) throw new Error('Este QR Code não é do Ponto Code.')

      const gps = await getPosition()
      if (!gps) throw new Error('Não foi possível pegar sua localização. Ative a localização do celular e permita o acesso para este site.')
      const res = await apiFetch<PunchResult>('/api/time-records/punch', {
        method: 'POST',
        body: JSON.stringify({
          qrToken: payload.token,
          locationId: payload.locationId,
          deviceId: deviceId(),
          deviceOs: /iphone|ipad|ipod/i.test(navigator.userAgent) ? 'ios' : 'android',
          appVersion: 'web-1.0',
          gps,
        }),
      })
      setResult(res)
      setMonthVersion(v => v + 1)
      if ('vibrate' in navigator) navigator.vibrate([0, 80, 40, 80])
      loadToday()
    } catch (err) {
      setResult({ success: false, message: (err as Error).message })
      if ('vibrate' in navigator) navigator.vibrate(300)
    } finally {
      setSending(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-8 pt-[calc(1rem+env(safe-area-inset-top))]">
      <header className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted">{todayLabel()}</p>
        <div className="-mr-2 flex">
          <IconButton icon={KeyRound} label="Trocar senha" onClick={() => setPwOpen(true)} />
          <IconButton icon={LogOut} label="Sair" onClick={onSignOut} />
        </div>
      </header>
      <ChangePasswordDialog open={pwOpen} onClose={() => setPwOpen(false)} />
      <ForcePasswordChange />

      <HeroCard title={firstName ? `${greeting}, ${firstName}!` : `${greeting}!`} records={records} schedule={schedule} />

      <button
        type="button"
        onClick={() => { setResult(null); setScanning(true) }}
        disabled={sending}
        className="mt-4 flex h-44 w-full flex-col items-center justify-center gap-3 rounded-xl bg-primary text-primary-fg shadow-lg transition-transform active:scale-[0.98] disabled:opacity-70 motion-reduce:active:scale-100"
      >
        {sending ? <Loader2 className="h-16 w-16 animate-spin" aria-hidden /> : <QrCode className="h-14 w-14" aria-hidden />}
        <span className="text-2xl font-bold">{sending ? 'Registrando…' : 'Bater ponto'}</span>
        <span className="text-sm opacity-90">Aponte a câmera para o QR Code do local</span>
      </button>

      <Card as="section" className="mt-6" aria-labelledby="today-title">
        <h2 id="today-title" className="border-b px-4 py-3 font-semibold text-fg">Seu ponto hoje</h2>
        {!records ? (
          <p className="px-4 py-6 text-center text-sm text-muted">Carregando…</p>
        ) : records.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted">Você ainda não registrou ponto hoje.</p>
        ) : (
          <ul className="divide-y">
            {records.map(r => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                <Clock className="h-5 w-5 shrink-0 text-subtle" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-fg">{PUNCH_LABEL[r.punch_type] ?? 'Ponto'}</p>
                  {r.locations?.name && <p className="truncate text-xs text-subtle">{r.locations.name}</p>}
                </div>
                <time dateTime={r.recorded_at} className="text-sm font-bold tabular-nums text-fg">{formatTime(r.recorded_at)}</time>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <MonthCard version={monthVersion} />
      <JustifySection />

      {scanning && <Scanner onResult={onScanned} onClose={() => setScanning(false)} />}
      <ResultSheet result={result} onClose={() => setResult(null)} />
    </main>
  )
}

/* ---------------- Cartão de boas-vindas ---------------- */

interface DaySchedule { name: string; entry_time: string | null; exit_time: string | null; expected_hours: number; work_days: number[] }

const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() }
const isoMinutes = (iso: string) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes() }
const tMinutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const dur = (min: number) => `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, '0')}`

/** Minutos trabalhados hoje: entrada→saída (e volta do intervalo→intervalo); período aberto conta até agora. */
function workedToday(records: TodayRecord[]) {
  let total = 0, open: number | null = null
  for (const r of [...records].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at))) {
    const t = new Date(r.recorded_at).getTime()
    if ((r.punch_type === 'entry' || r.punch_type === 'break_end' || r.punch_type === 'auto') && open === null) open = t
    else if (open !== null) { total += (t - open) / 60000; open = null }
  }
  if (open !== null) total += (Date.now() - open) / 60000
  return { minutes: Math.max(0, total), working: open !== null }
}

function HeroCard({ title, records, schedule }: { title: string; records: TodayRecord[] | null; schedule: DaySchedule | null }) {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 60000); return () => clearInterval(t) }, [])

  const list = records ?? []
  const { minutes, working } = workedToday(list)
  const weekday = ((new Date().getDay() + 6) % 7) + 1
  const workday = !schedule || (schedule.work_days ?? [1, 2, 3, 4, 5]).includes(weekday)
  const expected = schedule && workday ? Math.round(schedule.expected_hours * 60) : null
  const remaining = expected !== null ? Math.max(0, expected - minutes) : null

  // Mensagem principal
  let message = 'Bata o ponto quando chegar ao local de trabalho.'
  if (!workday) message = 'Hoje é sua folga. Se estiver trabalhando, as horas contam como extra.'
  else if (list.length === 0 && schedule?.entry_time) message = `Sua entrada está prevista para ${schedule.entry_time.slice(0, 5)}.`
  else if (list.length > 0 && working) message = remaining !== null && remaining > 0 ? `Faltam ${dur(remaining)} para completar o dia.` : 'Bom trabalho! Seu dia já está completo.'
  else if (list.length > 0) message = 'Ponto fechado por agora. Bom descanso!'

  // Chegou/saiu fora da tolerância (5 min) em relação à jornada
  let notice: { text: string; kind: 'late' | 'early_leave' | 'other'; reason: string } | null = null
  if (schedule?.entry_time && list.length > 0) {
    const first = [...list].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at))[0]
    const dev = isoMinutes(first.recorded_at) - tMinutes(schedule.entry_time)
    if (dev > 5) notice = { text: `Você chegou ${dur(dev)} depois do horário hoje.`, kind: 'late', reason: '' }
    else if (dev < -5) notice = { text: `Você chegou ${dur(-dev)} mais cedo hoje.`, kind: 'other', reason: 'Cheguei mais cedo porque ' }
  }
  if (schedule?.exit_time && list.length > 1 && !working) {
    const dev = isoMinutes(list[list.length - 1].recorded_at) - tMinutes(schedule.exit_time)
    if (dev < -5) notice = { text: `Você saiu ${dur(-dev)} mais cedo hoje.`, kind: 'early_leave', reason: '' }
    else if (dev > 5) notice = { text: `Você saiu ${dur(dev)} mais tarde hoje.`, kind: 'other', reason: 'Saí mais tarde porque ' }
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.2, 0.8, 0.2, 1] } }}
      className="relative mt-3 overflow-hidden rounded-xl border bg-surface p-5 shadow-sm"
      aria-labelledby="hello-title"
    >
      <div className="relative z-[1] max-w-[62%]">
        <h1 id="hello-title" className="text-xl font-bold tracking-tight text-fg">{title}</h1>
        <p className="mt-1.5 text-sm text-muted">{message}</p>
        {list.length > 0 && workday && (
          <p className="mt-3 text-sm text-fg">
            Hoje: <strong className="tabular-nums">{dur(minutes)}</strong>
            {expected !== null && <span className="text-muted"> de {dur(expected)}</span>}
          </p>
        )}
        {notice && (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('pc:open-justify', { detail: { kind: notice!.kind, reason: notice!.reason } }))}
            className="mt-3 inline-flex min-h-[40px] items-center rounded-sm text-left text-sm font-semibold text-primary underline decoration-primary/40 underline-offset-4"
          >
            {notice.text} Justificar
          </button>
        )}
      </div>
      <img src="/mascote/mascote-3-v2.webp" alt="" aria-hidden className="pointer-events-none absolute -right-3 top-3 w-[40%] max-w-[170px]" />
    </motion.section>
  )
}

/* ---------------- Seu mês ---------------- */

interface Mirror {
  month_visible?: boolean
  summary: { days_worked: number; total_worked_hours: number; expected_hours: number; balance_hours: number | null; balance_visible?: boolean }
  days: Record<string, { records: { recorded_at: string }[]; worked_minutes: number | null }>
}

const hrs = (n: number) => {
  const total = Math.round(Math.abs(n) * 60)
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, '0')}`
}

function MonthCard({ version }: { version: number }) {
  const [mirror, setMirror] = useState<Mirror | null>(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen]     = useState(false)
  const month = monthKey()

  useEffect(() => {
    apiFetch<Mirror>(`/api/reports/mirror?month=${month}`).then(setMirror).catch(() => setFailed(true))
  }, [month, version])

  if (failed || mirror?.month_visible === false) return null
  const s = mirror?.summary
  const balance = s?.balance_visible !== false ? s?.balance_hours ?? null : null
  const days = mirror ? Object.entries(mirror.days).sort(([a], [b]) => b.localeCompare(a)) : []

  return (
    <Card as="section" className="mt-4 p-4" aria-labelledby="month-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="month-title" className="font-semibold text-fg">Seu mês <span className="font-normal text-subtle">· {monthLabel(month)}</span></h2>
      </div>
      {!s ? (
        <p className="py-4 text-center text-sm text-muted">Carregando…</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-sm bg-surface-2 p-3">
              <p className="text-xs text-muted">Trabalhadas</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-fg">{hrs(s.total_worked_hours)}</p>
            </div>
            {balance !== null ? (
              <div className={balance >= 0 ? 'rounded-sm bg-success-soft p-3' : 'rounded-sm bg-danger-soft p-3'}>
                <p className={balance >= 0 ? 'text-xs text-success-soft-fg' : 'text-xs text-danger-soft-fg'}>{balance >= 0 ? 'Horas extras' : 'Horas devendo'}</p>
                <p className={balance >= 0 ? 'mt-0.5 text-xl font-bold tabular-nums text-success-soft-fg' : 'mt-0.5 text-xl font-bold tabular-nums text-danger-soft-fg'}>
                  {balance >= 0 ? '+' : '−'}{hrs(balance)}
                </p>
              </div>
            ) : (
              <div className="rounded-sm bg-surface-2 p-3">
                <p className="text-xs text-muted">Dias trabalhados</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-fg">{s.days_worked}</p>
              </div>
            )}
          </div>
          {days.length > 0 && (
            <Button variant="secondary" block className="mt-3" onClick={() => setOpen(true)}>Ver meu mês dia a dia</Button>
          )}
        </>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} title="Seu mês" description={monthLabel(month)}>
        <ul className="divide-y">
          {days.map(([date, day]) => (
            <li key={date} className="py-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium capitalize text-fg">
                  {new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}
                </span>
                <span className="text-sm font-semibold tabular-nums text-fg">{day.worked_minutes ? hrs(day.worked_minutes / 60) : '—'}</span>
              </div>
              <p className="mt-0.5 text-xs tabular-nums text-subtle">{day.records.map(r => formatTime(r.recorded_at)).join('  ·  ')}</p>
            </li>
          ))}
        </ul>
      </Dialog>
    </Card>
  )
}

/* ---------------- Justificativas ---------------- */

const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

type FixType = 'addition' | 'correction' | 'removal'
interface Correction { id: string; adjustment_type: FixType; requested_time: string; status: 'pending' | 'approved' | 'rejected'; review_note: string | null }

const FIX_LABEL: Record<FixType, string> = { addition: 'Esqueci de bater', correction: 'Horário errado', removal: 'Batida a mais' }
const FIX_STATUS = {
  pending:  { label: 'Em análise', tone: 'warning' as const },
  approved: { label: 'Aprovada',   tone: 'success' as const },
  rejected: { label: 'Recusada',   tone: 'danger' as const },
}

function CorrectionDialog({ open, onClose, onSent }: { open: boolean; onClose: () => void; onSent: () => void }) {
  const [type, setType]         = useState<FixType>('addition')
  const [date, setDate]         = useState(localDate())
  const [time, setTime]         = useState('')
  const [punchType, setPunchType] = useState<'entry' | 'exit'>('exit')
  const [dayPunches, setDayPunches] = useState<TodayRecord[]>([])
  const [recordId, setRecordId] = useState('')
  const [reason, setReason]     = useState('')
  const [sending, setSending]   = useState(false)
  const [error, setError]       = useState('')
  const toast = useToast()

  useEffect(() => {
    if (!open) return
    setType('addition'); setDate(localDate()); setTime(''); setPunchType('exit'); setRecordId(''); setReason(''); setError('')
  }, [open])

  // Batidas do dia escolhido, para corrigir ou ignorar
  useEffect(() => {
    if (!open || type === 'addition') return
    let cancelled = false
    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return
      const from = new Date(`${date}T00:00:00`), to = new Date(`${date}T23:59:59`)
      const { data } = await supabase
        .from('time_records')
        .select('id, recorded_at, punch_type, locations(name)')
        .eq('employee_id', session.user.id)
        .gte('recorded_at', from.toISOString())
        .lte('recorded_at', to.toISOString())
        .order('recorded_at')
      if (!cancelled) { setDayPunches((data ?? []) as unknown as TodayRecord[]); setRecordId('') }
    })()
    return () => { cancelled = true }
  }, [open, type, date])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (type !== 'addition' && !recordId) { setError('Escolha qual batida.'); return }
    if (type !== 'removal' && !/^\d{2}:\d{2}$/.test(time)) { setError('Informe o horário certo.'); return }
    if (reason.trim().length < 3) { setError('Explique o motivo em poucas palavras.'); return }
    const original = dayPunches.find(p => p.id === recordId)
    const requested = type === 'removal' ? original!.recorded_at : new Date(`${date}T${time}:00`).toISOString()
    if (new Date(requested) > new Date()) { setError('O horário não pode ser no futuro.'); return }

    setSending(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Sua sessão expirou. Entre de novo.')
      const { data: me } = await supabase.from('employees').select('company_id').eq('id', session.user.id).single()
      if (!me) throw new Error('Cadastro não encontrado.')
      const { error } = await supabase.from('time_adjustments').insert({
        company_id: me.company_id,
        employee_id: session.user.id,
        adjustment_type: type,
        record_id: type === 'addition' ? null : recordId,
        original_time: original?.recorded_at ?? null,
        requested_time: requested,
        punch_type: type === 'addition' ? punchType : null,
        reason: reason.trim(),
      })
      if (error) throw new Error('Não foi possível enviar o pedido.')
      toast({ title: 'Pedido de correção enviado', description: 'Seu gestor vai analisar.' })
      onSent()
      onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Pedir correção do ponto"
      description="A batida original fica guardada. Se o gestor aprovar, a correção passa a valer nas suas horas."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="fix-form" loading={sending}>Enviar pedido</Button>
        </>
      }
    >
      <form id="fix-form" onSubmit={submit} noValidate className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label="O que aconteceu">
          <Select value={type} onChange={e => setType(e.target.value as FixType)}>
            <option value="addition">Esqueci de bater o ponto</option>
            <option value="correction">Bati em horário errado</option>
            <option value="removal">Bati a mais (sem querer)</option>
          </Select>
        </Field>
        <Field label="Dia">
          <Input type="date" value={date} max={localDate()} onChange={e => setDate(e.target.value)} />
        </Field>

        {type === 'addition' ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Era">
              <Select value={punchType} onChange={e => setPunchType(e.target.value as 'entry' | 'exit')}>
                <option value="entry">Entrada</option>
                <option value="exit">Saída</option>
              </Select>
            </Field>
            <Field label="Horário certo">
              <Input type="time" value={time} onChange={e => setTime(e.target.value)} />
            </Field>
          </div>
        ) : (
          <Field label={type === 'removal' ? 'Qual batida ignorar' : 'Qual batida corrigir'}>
            {dayPunches.length === 0 ? (
              <p className="text-sm text-muted">Nenhuma batida neste dia.</p>
            ) : (
              <Select value={recordId} onChange={e => setRecordId(e.target.value)}>
                <option value="">Escolha…</option>
                {dayPunches.map(p => (
                  <option key={p.id} value={p.id}>{formatTime(p.recorded_at)} — {PUNCH_LABEL[p.punch_type] ?? 'Ponto'}</option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {type === 'correction' && (
          <Field label="Horário certo">
            <Input type="time" value={time} onChange={e => setTime(e.target.value)} />
          </Field>
        )}
        <Field label="Motivo" required>
          <Textarea rows={2} value={reason} onChange={e => setReason(e.target.value)} placeholder="Ex.: esqueci de bater a saída às 18h" />
        </Field>
      </form>
    </Dialog>
  )
}

function JustifySection() {
  const [list, setList]       = useState<Justification[] | null>(null)
  const [open, setOpen]       = useState(false)
  const [date, setDate]       = useState(localDate())
  const [kind, setKind]       = useState<JustificationKind>('late')
  const [reason, setReason]   = useState('')
  const [file, setFile]       = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError]     = useState('')
  const [fixOpen, setFixOpen] = useState(false)
  const [fixes, setFixes]     = useState<Correction[]>([])
  const toast = useToast()

  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    const [j, a] = await Promise.all([
      supabase.from('justifications').select('*').eq('employee_id', session.user.id).order('created_at', { ascending: false }).limit(10),
      supabase.from('time_adjustments').select('id, adjustment_type, requested_time, status, review_note, created_at').eq('employee_id', session.user.id).order('created_at', { ascending: false }).limit(10),
    ])
    setList((j.data ?? []) as Justification[])
    setFixes((a.data ?? []) as Correction[])
  }, [])

  useEffect(() => { load() }, [load])

  function reset() {
    setDate(localDate()); setKind('late'); setReason(''); setFile(null); setError('')
  }

  // Aberto pelo aviso "chegou mais cedo/atrasado" do cartão de boas-vindas
  useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<{ kind: JustificationKind; reason: string }>).detail
      reset(); setKind(d.kind); setReason(d.reason); setOpen(true)
    }
    window.addEventListener('pc:open-justify', onOpen)
    return () => window.removeEventListener('pc:open-justify', onOpen)
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (reason.trim().length < 3) { setError('Explique o motivo em poucas palavras.'); return }
    if (file && file.size > 10 * 1024 * 1024) { setError('O arquivo pode ter no máximo 10 MB.'); return }
    setSending(true); setError('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Sua sessão expirou. Entre de novo.')
      const { data: me } = await supabase.from('employees').select('company_id').eq('id', session.user.id).single()
      if (!me) throw new Error('Cadastro não encontrado.')

      let attachment_path: string | null = null
      if (file) {
        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
        const path = `${me.company_id}/${session.user.id}/${crypto.randomUUID()}.${ext}`
        const up = await supabase.storage.from(JUSTIFICATIONS_BUCKET).upload(path, file, { contentType: file.type || undefined })
        if (up.error) throw new Error('Não foi possível enviar o arquivo. Use foto (JPG/PNG) ou PDF de até 10 MB.')
        attachment_path = path
      }

      const { error } = await supabase.from('justifications').insert({
        company_id: me.company_id, employee_id: session.user.id, date, kind, reason: reason.trim(), attachment_path,
      })
      if (error) throw new Error('Não foi possível enviar a justificativa.')

      toast({ title: 'Justificativa enviada', description: 'Seu gestor vai analisar.' })
      setOpen(false); reset(); load()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSending(false)
    }
  }

  return (
    <Card as="section" className="mt-4 p-4" aria-labelledby="just-title">
      <h2 id="just-title" className="font-semibold text-fg">Pedidos</h2>
      <p className="mt-1 text-sm text-muted">Esqueceu de bater, bateu errado, chegou atrasado ou faltou? Peça aqui e seu gestor analisa.</p>
      <div className="mt-3 grid gap-2">
        <Button variant="secondary" icon={Clock} block onClick={() => setFixOpen(true)}>
          Pedir correção do ponto
        </Button>
        <Button variant="secondary" icon={FileText} block onClick={() => { reset(); setOpen(true) }}>
          Justificar atraso ou falta
        </Button>
      </div>

      {fixes.length > 0 && (
        <ul className="mt-3 divide-y border-t">
          {fixes.map(f => (
            <li key={f.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-fg">{FIX_LABEL[f.adjustment_type]} · <span className="capitalize">{formatDay(localDate(new Date(f.requested_time)))}</span></p>
                <p className="truncate text-xs text-subtle">{f.review_note ? `Gestor: ${f.review_note}` : f.adjustment_type === 'removal' ? 'Ignorar batida' : `Horário pedido: ${formatTime(f.requested_time)}`}</p>
              </div>
              <Badge tone={FIX_STATUS[f.status].tone}>{FIX_STATUS[f.status].label}</Badge>
            </li>
          ))}
        </ul>
      )}
      <CorrectionDialog open={fixOpen} onClose={() => setFixOpen(false)} onSent={load} />

      {list && list.length > 0 && (
        <ul className="mt-3 divide-y border-t">
          {list.map(j => (
            <li key={j.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-fg">{KIND_LABEL[j.kind]} · <span className="capitalize">{formatDay(j.date)}</span></p>
                <p className="truncate text-xs text-subtle">{j.review_note ? `Gestor: ${j.review_note}` : j.reason}</p>
              </div>
              {j.attachment_path && <Paperclip className="h-4 w-4 shrink-0 text-subtle" aria-label="Com anexo" />}
              <Badge tone={JUST_STATUS[j.status].tone}>{JUST_STATUS[j.status].label}</Badge>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Justificar atraso ou falta"
        description="Seu gestor recebe o pedido e responde por aqui."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" form="justify-form" loading={sending}>Enviar justificativa</Button>
          </>
        }
      >
        <form id="justify-form" onSubmit={submit} noValidate className="space-y-4">
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Dia">
              <Input type="date" value={date} max={localDate()} onChange={e => setDate(e.target.value)} required />
            </Field>
            <Field label="O que aconteceu">
              <Select value={kind} onChange={e => setKind(e.target.value as JustificationKind)}>
                {(Object.keys(KIND_LABEL) as JustificationKind[]).map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Motivo" required>
            <Textarea rows={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="Ex.: consulta médica pela manhã" />
          </Field>
          <Field label="Anexo" hint="Opcional. Foto ou PDF de até 10 MB, como um atestado.">
            <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-sm border border-dashed px-3 py-2 text-sm text-muted hover:bg-surface-2">
              <Paperclip className="h-5 w-5 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{file ? file.name : 'Tirar foto ou escolher arquivo'}</span>
              <input
                type="file"
                accept="image/*,application/pdf"
                className="sr-only"
                onChange={e => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </Field>
        </form>
      </Dialog>
    </Card>
  )
}

/* ---------------- Leitor de QR Code ---------------- */

function Scanner({ onResult, onClose }: { onResult: (data: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState('')
  const done = useRef(false)

  useEffect(() => {
    let stream: MediaStream | undefined
    let raf = 0
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      } catch {
        setError('Não foi possível abrir a câmera. Permita o acesso à câmera para este site e tente de novo.')
        return
      }
      const video = videoRef.current
      if (!video) return
      video.srcObject = stream
      await video.play().catch(() => {})
      const tick = () => {
        if (done.current) return
        if (video.readyState === video.HAVE_ENOUGH_DATA && ctx) {
          const w = video.videoWidth, h = video.videoHeight
          const scale = Math.min(1, 640 / Math.max(w, h))
          canvas.width = Math.round(w * scale)
          canvas.height = Math.round(h * scale)
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
          const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })
          if (code?.data) {
            done.current = true
            onResult(code.data)
            return
          }
        }
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }
    start()
    return () => {
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach(t => t.stop())
    }
  }, [onResult])

  return (
    <div role="dialog" aria-modal="true" aria-label="Ler QR Code" className="fixed inset-0 z-overlay flex flex-col bg-black">
      <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
      <div className="relative flex items-center justify-between px-4 pt-[calc(1rem+env(safe-area-inset-top))]">
        <p className="text-base font-semibold text-white">Aponte para o QR Code</p>
        <button type="button" onClick={onClose} aria-label="Fechar câmera" className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white">
          <X className="h-6 w-6" aria-hidden />
        </button>
      </div>
      <div className="relative flex flex-1 items-center justify-center">
        {error ? (
          <div className="mx-6 rounded-md bg-surface p-5 text-center">
            <Camera className="mx-auto mb-3 h-8 w-8 text-danger" aria-hidden />
            <p className="text-sm text-fg">{error}</p>
            <Button variant="secondary" className="mt-4" onClick={onClose}>Voltar</Button>
          </div>
        ) : (
          <div className="h-64 w-64 rounded-lg border-4 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" aria-hidden />
        )}
      </div>
    </div>
  )
}

/* ---------------- Resultado ---------------- */

function ResultSheet({ result, onClose }: { result: PunchResult | null; onClose: () => void }) {
  const ok = result?.success
  const warn = ok && result?.status === 'suspicious'
  return (
    <AnimatePresence>
      {result && (
        <div className="fixed inset-0 z-overlay flex items-end justify-center sm:items-center">
          <motion.div className="absolute inset-0 bg-overlay/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} aria-hidden />
          <motion.div
            role="dialog" aria-modal="true" aria-label="Resultado"
            initial={{ y: '100%' }} animate={{ y: 0, transition: spring }} exit={{ y: '100%' }}
            className="relative w-full max-w-md rounded-t-xl bg-surface px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-6 text-center shadow-lg sm:rounded-xl"
          >
            {ok
              ? (warn ? <AlertTriangle className="mx-auto h-14 w-14 text-warning" aria-hidden /> : <CheckCircle2 className="mx-auto h-14 w-14 text-success" aria-hidden />)
              : <XCircle className="mx-auto h-14 w-14 text-danger" aria-hidden />}
            <h2 className="mt-3 text-xl font-bold text-fg">{ok ? (warn ? 'Ponto registrado com aviso' : 'Ponto registrado!') : 'Ponto não registrado'}</h2>
            <p className="mt-1 text-sm text-muted">{result.message}</p>
            {ok && result.recordedAt && (
              <div className="mt-4 space-y-2 rounded-sm bg-surface-2 p-3 text-left text-sm">
                <p className="flex justify-between"><span className="text-muted">Horário</span><span className="font-bold tabular-nums text-fg">{formatTime(result.recordedAt)}</span></p>
                {result.locationName && <p className="flex justify-between gap-3"><span className="text-muted">Local</span><span className="flex items-center gap-1 truncate font-medium text-fg"><MapPin className="h-4 w-4" aria-hidden />{result.locationName}</span></p>}
                {result.protocol && <p className="flex justify-between"><span className="text-muted">Comprovante</span><Badge>{result.protocol}</Badge></p>}
              </div>
            )}
            <Button block className="mt-5" onClick={onClose}>OK</Button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

/* ---------------- Utilidades ---------------- */

function deviceId() {
  const key = 'pc:device-id'
  let id = localStorage.getItem(key)
  if (!id) {
    id = `web-${crypto.randomUUID()}`
    localStorage.setItem(key, id)
  }
  return id
}

function getPosition(): Promise<{ latitude: number; longitude: number; accuracy: number } | undefined> {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve(undefined)
    navigator.geolocation.getCurrentPosition(
      p => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy || 100 }),
      () => resolve(undefined),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  })
}
