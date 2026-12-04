import { Router, Request, Response } from 'express'
import { requireAuth, requireRole } from '../../shared/middleware/auth'
import { supabase } from '../../config/supabase'

const router = Router()

// ----------------------------------------------------------------
// GET /reports/mirror?employee_id=...&month=2026-12
// Espelho de ponto mensal — exigência da CLT/Portaria 671
// ----------------------------------------------------------------
router.get('/mirror', requireAuth, async (req: Request, res: Response) => {
  const isManager = ['manager', 'admin'].includes(req.employee.role)

  // Funcionário só pode ver o próprio espelho
  const employeeId = isManager
    ? (req.query.employee_id as string ?? req.self.id)
    : req.self.id
  // O próprio espelho é sempre da empresa real da pessoa
  const companyId = employeeId === req.self.id ? req.self.company_id : req.employee.company_id

  const month = (req.query.month as string) ?? new Date().toISOString().slice(0, 7)
  const [year, mon] = month.split('-').map(Number)

  const start = new Date(year, mon - 1, 1)
  const end   = new Date(year, mon, 0, 23, 59, 59)

  // Busca o funcionário
  const { data: employee } = await supabase
    .from('employees')
    .select('id, name, cpf, position, department, company_id')
    .eq('id', employeeId)
    .eq('company_id', companyId)
    .single()

  if (!employee) {
    res.status(404).json({ error: 'Funcionário não encontrado' })
    return
  }

  // Busca os registros do mês
  const { data: records } = await supabase
    .from('time_records')
    .select('id, recorded_at, punch_type, status, record_hash, locations(name)')
    .eq('employee_id', employeeId)
    .gte('recorded_at', start.toISOString())
    .lte('recorded_at', end.toISOString())
    .order('recorded_at', { ascending: true })

  // Busca a jornada atual do funcionário
  const { data: scheduleLink } = await supabase
    .from('employee_schedules')
    .select('work_schedules(name, expected_hours, entry_time, exit_time, tolerance_min)')
    .eq('employee_id', employeeId)
    .is('ends_at', null)
    .order('starts_at', { ascending: false })
    .limit(1)
    .single()

  // Busca ajustes aprovados no mês
  const { data: adjustments } = await supabase
    .from('time_adjustments')
    .select('id, adjustment_type, original_time, requested_time, reason, reviewed_at')
    .eq('employee_id', employeeId)
    .eq('status', 'approved')
    .gte('requested_time', start.toISOString())
    .lte('requested_time', end.toISOString())

  // Agrupa registros por dia
  const days = groupByDay(records ?? [])

  // Calcula totais
  const fullSummary = calculateSummary(days, (scheduleLink as any)?.work_schedules?.expected_hours ?? 8)

  // Funcionário vendo o próprio espelho: a empresa decide o que ele vê do saldo
  let balanceVisible = true
  if (employeeId === req.self.id && req.self.role === 'employee') {
    const { data: company } = await supabase.from('companies').select('employee_balance_view').eq('id', companyId).single()
    const view = company?.employee_balance_view ?? 'all'
    const b = fullSummary.balance_hours
    balanceVisible = view === 'all' || (view === 'overtime' && b > 0) || (view === 'deficit' && b < 0)
  }
  const summary = balanceVisible
    ? { ...fullSummary, balance_visible: true }
    : { ...fullSummary, balance_hours: null, balance_label: null, balance_visible: false }

  res.json({
    employee: {
      id:         employee.id,
      name:       employee.name,
      cpf:        employee.cpf ? maskCpf(employee.cpf) : null,
      position:   employee.position,
      department: employee.department,
    },
    period:   { month, start: start.toISOString(), end: end.toISOString() },
    schedule: (scheduleLink as any)?.work_schedules ?? null,
    days,
    adjustments: adjustments ?? [],
    summary,
  })
})

// ----------------------------------------------------------------
// GET /reports/summary?month=2026-12
// Resumo de todos os funcionários (managers)
// ----------------------------------------------------------------
router.get('/summary', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const month = (req.query.month as string) ?? new Date().toISOString().slice(0, 7)
  const [year, mon] = month.split('-').map(Number)
  const start = new Date(year, mon - 1, 1)
  const end   = new Date(year, mon, 0, 23, 59, 59)

  const { data: employees } = await supabase
    .from('employees')
    .select('id, name, department, position')
    .eq('company_id', req.employee.company_id)
    .eq('is_active', true)
    .eq('tracks_time', true)
    .order('name')

  if (!employees?.length) {
    res.json({ month, employees: [] })
    return
  }

  // Busca contagens por funcionário em uma única query
  const { data: counts } = await supabase
    .from('time_records')
    .select('employee_id, recorded_at, punch_type, status')
    .eq('company_id', req.employee.company_id)
    .gte('recorded_at', start.toISOString())
    .lte('recorded_at', end.toISOString())

  const byEmployee = new Map<string, typeof counts>()
  for (const r of counts ?? []) {
    if (!byEmployee.has(r.employee_id)) byEmployee.set(r.employee_id, [])
    byEmployee.get(r.employee_id)!.push(r)
  }

  const result = employees.map(emp => {
    const recs = byEmployee.get(emp.id) ?? []
    const days = new Set(recs.map(r => r.recorded_at.slice(0, 10))).size
    const suspicious = recs.filter(r => r.status === 'suspicious').length

    return {
      ...emp,
      total_records: recs.length,
      days_worked:   days,
      suspicious_records: suspicious,
    }
  })

  res.json({ month, employees: result })
})

// ----------------------------------------------------------------
// GET /reports/overtime?month=2026-12 — horas extras por funcionário
// ----------------------------------------------------------------
router.get('/overtime', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const month = (req.query.month as string) ?? new Date().toISOString().slice(0, 7)
  const [year, mon] = month.split('-').map(Number)
  const start = new Date(year, mon - 1, 1)
  const end   = new Date(year, mon, 0, 23, 59, 59)

  const { data: records } = await supabase
    .from('time_records')
    .select('employee_id, recorded_at, punch_type, employees!inner(name, department, tracks_time)')
    .eq('company_id', req.employee.company_id)
    .gte('recorded_at', start.toISOString())
    .lte('recorded_at', end.toISOString())
    .eq('status', 'valid')
    .eq('employees.tracks_time', true)
    .order('recorded_at', { ascending: true })

  // Agrupa por funcionário e calcula horas trabalhadas
  const byEmployee = new Map<string, { name: string; department: string; records: any[] }>()
  for (const r of records ?? []) {
    const emp = r.employees as any
    if (!byEmployee.has(r.employee_id)) {
      byEmployee.set(r.employee_id, { name: emp?.name, department: emp?.department, records: [] })
    }
    byEmployee.get(r.employee_id)?.records.push(r)
  }

  const result: any[] = []
  for (const [empId, { name, department, records: recs }] of byEmployee) {
    const days = groupByDay(recs as any[])
    const totalWorkedMin = Object.values(days).reduce((acc, day) => acc + (day.worked_minutes ?? 0), 0)
    const expectedMin = Object.keys(days).length * 8 * 60
    const overtimeMin = Math.max(0, totalWorkedMin - expectedMin)

    result.push({
      employee_id:    empId,
      name,
      department,
      total_worked_hours:  +(totalWorkedMin / 60).toFixed(2),
      expected_hours:      +(expectedMin / 60).toFixed(2),
      overtime_hours:      +(overtimeMin / 60).toFixed(2),
    })
  }

  result.sort((a, b) => b.overtime_hours - a.overtime_hours)
  res.json({ month, employees: result })
})

// ----------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------

function groupByDay(records: any[]) {
  const days: Record<string, { records: any[]; worked_minutes: number | null }> = {}

  for (const r of records) {
    const day = r.recorded_at.slice(0, 10)
    if (!days[day]) days[day] = { records: [], worked_minutes: null }
    days[day].records.push(r)
  }

  // Calcula horas trabalhadas por dia (entry → exit, descontando intervalos)
  for (const day of Object.values(days)) {
    day.worked_minutes = calcWorkedMinutes(day.records)
  }

  return days
}

function calcWorkedMinutes(records: any[]): number | null {
  const sorted = [...records].sort((a, b) =>
    new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
  )

  let total = 0
  let entryTime: Date | null = null

  for (const r of sorted) {
    const t = new Date(r.recorded_at)
    if (r.punch_type === 'entry' || (r.punch_type === 'auto' && !entryTime)) {
      entryTime = t
    } else if ((r.punch_type === 'exit' || r.punch_type === 'auto') && entryTime) {
      total += (t.getTime() - entryTime.getTime()) / 60000
      entryTime = null
    }
  }

  return total > 0 ? Math.round(total) : null
}

function calculateSummary(days: ReturnType<typeof groupByDay>, expectedHoursPerDay: number) {
  const totalDays    = Object.keys(days).length
  const totalWorked  = Object.values(days).reduce((s, d) => s + (d.worked_minutes ?? 0), 0)
  const expectedMin  = totalDays * expectedHoursPerDay * 60
  const balance      = totalWorked - expectedMin

  return {
    days_worked:          totalDays,
    total_worked_hours:   +(totalWorked / 60).toFixed(2),
    expected_hours:       +(expectedMin / 60).toFixed(2),
    balance_hours:        +(balance / 60).toFixed(2),
    balance_label:        balance >= 0 ? `+${(balance / 60).toFixed(2)}h` : `${(balance / 60).toFixed(2)}h`,
  }
}

function maskCpf(cpf: string) {
  return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '***.$2.***-**')
}

export default router
