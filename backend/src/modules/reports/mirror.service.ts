import { supabase } from '../../config/supabase'

// Dia do ponto no horário de Brasília (o servidor roda em UTC: batidas após 21h cairiam no dia seguinte)
const TZ = 'America/Sao_Paulo'
export const dayKey = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ })

export interface PunchLike {
  id?: string
  recorded_at: string
  punch_type: string
  adjusted?: boolean
  [k: string]: unknown
}

export interface ApprovedAdjustment {
  id: string
  adjustment_type: 'correction' | 'addition' | 'removal'
  record_id: string | null
  requested_time: string
  punch_type: string | null
}

/**
 * Aplica correções aprovadas sobre as batidas originais, sem alterá-las no banco:
 * batida esquecida entra, batida corrigida muda de horário, batida a mais sai do cálculo.
 */
export function applyAdjustments<T extends PunchLike>(records: T[], adjustments: ApprovedAdjustment[]): PunchLike[] {
  const removed = new Set(adjustments.filter(a => a.adjustment_type === 'removal' && a.record_id).map(a => a.record_id))
  const corrected = new Map(
    adjustments.filter(a => a.adjustment_type === 'correction' && a.record_id).map(a => [a.record_id, a.requested_time]),
  )
  const result: PunchLike[] = records
    .filter(r => !r.id || !removed.has(r.id))
    .map(r => (r.id && corrected.has(r.id) ? { ...r, recorded_at: corrected.get(r.id)!, adjusted: true } : r))
  for (const a of adjustments) {
    if (a.adjustment_type === 'addition') {
      result.push({ id: `ajuste-${a.id}`, recorded_at: a.requested_time, punch_type: a.punch_type ?? 'auto', adjusted: true })
    }
  }
  return result.sort((x, y) => x.recorded_at.localeCompare(y.recorded_at))
}

export function groupByDay(records: PunchLike[]) {
  const days: Record<string, { records: PunchLike[]; worked_minutes: number | null; absent?: boolean }> = {}
  for (const r of records) {
    const day = dayKey(r.recorded_at)
    if (!days[day]) days[day] = { records: [], worked_minutes: null }
    days[day].records.push(r)
  }
  for (const day of Object.values(days)) day.worked_minutes = calcWorkedMinutes(day.records)
  return days
}

function calcWorkedMinutes(records: PunchLike[]): number | null {
  const sorted = [...records].sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime())
  let total = 0
  let entryTime: Date | null = null
  for (const r of sorted) {
    const t = new Date(r.recorded_at)
    if (r.punch_type === 'entry' || r.punch_type === 'break_end' || (r.punch_type === 'auto' && !entryTime)) {
      entryTime = t
    } else if ((r.punch_type === 'exit' || r.punch_type === 'break_start' || r.punch_type === 'auto') && entryTime) {
      total += (t.getTime() - entryTime.getTime()) / 60000
      entryTime = null
    }
  }
  return total > 0 ? Math.round(total) : null
}

export interface Schedule {
  name: string
  expected_hours: number
  entry_time: string | null
  exit_time: string | null
  work_days: number[] | null
}

const localMinutes = (iso: string) => {
  const [h, m] = new Date(iso).toLocaleTimeString('en-GB', { timeZone: TZ, hour12: false }).split(':').map(Number)
  return h * 60 + m
}
const timeMinutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const isoWeekday = (date: string) => { const d = new Date(date + 'T12:00:00Z').getUTCDay(); return d === 0 ? 7 : d }

/**
 * Saldo pela jornada, seguindo a CLT (art. 58, §1º): variações de até 5 min por marcação,
 * no máximo 10 min no dia, não contam. Passou disso, conta a diferença inteira.
 * Dia de trabalho sem batida (fora feriado) = falta. Batida em dia de folga = tudo extra.
 */
export function calculateWithSchedule(
  days: ReturnType<typeof groupByDay>,
  schedule: Schedule,
  month: string,
  holidays: Set<string>,
) {
  const [y, m] = month.split('-').map(Number)
  const today = dayKey(new Date().toISOString())
  const lastDay = new Date(y, m, 0).getDate()
  const expectedPerDay = Math.round(schedule.expected_hours * 60)
  const workDays = new Set(schedule.work_days ?? [1, 2, 3, 4, 5])

  let worked = 0, expected = 0, balance = 0, absences = 0
  for (let d = 1; d <= lastDay; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`
    if (date > today) break
    const day = days[date]
    const isWorkday = workDays.has(isoWeekday(date)) && !holidays.has(date)
    const dayWorked = day?.worked_minutes ?? 0
    worked += dayWorked

    if (!isWorkday) { balance += dayWorked; continue }
    expected += expectedPerDay
    if (!day || day.records.length === 0) {
      // Dia de hoje ainda em andamento não conta como falta
      if (date < today) { absences++; balance -= expectedPerDay; days[date] = { records: [], worked_minutes: null, absent: true } as never }
      else expected -= expectedPerDay
      continue
    }
    let delta = dayWorked - expectedPerDay
    if (schedule.entry_time && schedule.exit_time) {
      const sorted = [...day.records].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at))
      const entryDev = Math.abs(localMinutes(sorted[0].recorded_at) - timeMinutes(schedule.entry_time))
      const exitDev = sorted.length > 1 ? Math.abs(localMinutes(sorted[sorted.length - 1].recorded_at) - timeMinutes(schedule.exit_time)) : Infinity
      if (entryDev <= 5 && exitDev <= 5 && entryDev + exitDev <= 10) delta = 0
    }
    balance += delta
  }

  return {
    days_worked:        Object.values(days).filter(d => d.records.length > 0).length,
    absences,
    total_worked_hours: +(worked / 60).toFixed(2),
    expected_hours:     +(expected / 60).toFixed(2),
    balance_hours:      +(balance / 60).toFixed(2),
    balance_label:      balance >= 0 ? `+${(balance / 60).toFixed(2)}h` : `${(balance / 60).toFixed(2)}h`,
  }
}

export function calculateSummary(days: ReturnType<typeof groupByDay>, expectedHoursPerDay: number) {
  const totalDays   = Object.keys(days).length
  const totalWorked = Object.values(days).reduce((s, d) => s + (d.worked_minutes ?? 0), 0)
  const expectedMin = totalDays * expectedHoursPerDay * 60
  const balance     = totalWorked - expectedMin
  return {
    days_worked:        totalDays,
    total_worked_hours: +(totalWorked / 60).toFixed(2),
    expected_hours:     +(expectedMin / 60).toFixed(2),
    balance_hours:      +(balance / 60).toFixed(2),
    balance_label:      balance >= 0 ? `+${(balance / 60).toFixed(2)}h` : `${(balance / 60).toFixed(2)}h`,
  }
}

export function monthRange(month: string) {
  const [year, mon] = month.split('-').map(Number)
  return { start: new Date(year, mon - 1, 1), end: new Date(year, mon, 0, 23, 59, 59) }
}

const maskCpf = (cpf: string) => cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '***.$2.***-**')

export async function approvedAdjustments(filter: { employeeId?: string; companyId?: string }, start: Date, end: Date) {
  let q = supabase
    .from('time_adjustments')
    .select('id, employee_id, adjustment_type, record_id, original_time, requested_time, punch_type, reason, reviewed_at')
    .eq('status', 'approved')
    .gte('requested_time', start.toISOString())
    .lte('requested_time', end.toISOString())
  if (filter.employeeId) q = q.eq('employee_id', filter.employeeId)
  if (filter.companyId) q = q.eq('company_id', filter.companyId)
  const { data } = await q
  return (data ?? []) as (ApprovedAdjustment & { employee_id: string; original_time: string | null; reason: string; reviewed_at: string | null })[]
}

/** Espelho de ponto do mês com as correções aprovadas aplicadas. null se o funcionário não for da empresa. */
export async function buildMirror(employeeId: string, companyId: string, month: string) {
  const { start, end } = monthRange(month)

  const { data: employee } = await supabase
    .from('employees')
    .select('id, name, cpf, position, department, company_id')
    .eq('id', employeeId)
    .eq('company_id', companyId)
    .single()
  if (!employee) return null

  const [{ data: records }, { data: scheduleLink }, adjustments] = await Promise.all([
    supabase
      .from('time_records')
      .select('id, recorded_at, punch_type, status, record_hash, locations(name)')
      .eq('employee_id', employeeId)
      .gte('recorded_at', start.toISOString())
      .lte('recorded_at', end.toISOString())
      .order('recorded_at', { ascending: true }),
    supabase
      .from('employee_schedules')
      .select('work_schedules(name, expected_hours, entry_time, exit_time, break_start, break_end, work_days)')
      .eq('employee_id', employeeId)
      .is('ends_at', null)
      .order('starts_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    approvedAdjustments({ employeeId }, start, end),
  ])

  const schedule = (scheduleLink as { work_schedules?: Schedule | null } | null)?.work_schedules ?? null
  const days = groupByDay(applyAdjustments((records ?? []) as PunchLike[], adjustments))

  let summary
  if (schedule) {
    const { data: hol } = await supabase.from('holidays').select('date')
      .or(`company_id.eq.${companyId},is_national.eq.true`)
      .gte('date', `${month}-01`).lte('date', `${month}-31`)
    summary = calculateWithSchedule(days, schedule, month, new Set((hol ?? []).map(h => h.date)))
  } else {
    summary = { ...calculateSummary(days, 8), absences: 0 }
  }

  return {
    employee: {
      id:         employee.id,
      name:       employee.name,
      cpf:        employee.cpf ? maskCpf(employee.cpf) : null,
      position:   employee.position,
      department: employee.department,
    },
    period:      { month, start: start.toISOString(), end: end.toISOString() },
    schedule,
    days,
    adjustments,
    summary,
  }
}
