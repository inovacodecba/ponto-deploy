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
  const days: Record<string, { records: PunchLike[]; worked_minutes: number | null }> = {}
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
      .select('work_schedules(name, expected_hours, entry_time, exit_time, tolerance_min)')
      .eq('employee_id', employeeId)
      .is('ends_at', null)
      .order('starts_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    approvedAdjustments({ employeeId }, start, end),
  ])

  const schedule = (scheduleLink as { work_schedules?: { name: string; expected_hours: number } | null } | null)?.work_schedules ?? null
  const days = groupByDay(applyAdjustments((records ?? []) as PunchLike[], adjustments))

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
    summary:     calculateSummary(days, schedule?.expected_hours ?? 8),
  }
}
