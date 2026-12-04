import { Router, Request, Response } from 'express'
import { requireAuth, requireRole } from '../../shared/middleware/auth'
import { supabase } from '../../config/supabase'
import { applyAdjustments, approvedAdjustments, buildMirror, groupByDay } from './mirror.service'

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

  const mirror = await buildMirror(employeeId, companyId, month)
  if (!mirror) {
    res.status(404).json({ error: 'Funcionário não encontrado' })
    return
  }

  // Funcionário vendo o próprio espelho: a empresa decide o que ele vê das horas
  let balanceVisible = true
  if (employeeId === req.self.id && req.self.role === 'employee') {
    const { data: company } = await supabase.from('companies').select('employee_balance_view').eq('id', companyId).single()
    const view = company?.employee_balance_view ?? 'all'
    if (view === 'punches_only') {
      res.json({ period: { month }, month_visible: false })
      return
    }
    const b = mirror.summary.balance_hours
    balanceVisible = view === 'all' || (view === 'overtime' && b > 0) || (view === 'deficit' && b < 0)
  }

  res.json({
    ...mirror,
    summary: balanceVisible
      ? { ...mirror.summary, balance_visible: true }
      : { ...mirror.summary, balance_hours: null, balance_label: null, balance_visible: false },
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
    .select('id, employee_id, recorded_at, punch_type, employees!inner(name, department, tracks_time)')
    .eq('company_id', req.employee.company_id)
    .gte('recorded_at', start.toISOString())
    .lte('recorded_at', end.toISOString())
    .eq('status', 'valid')
    .eq('employees.tracks_time', true)
    .order('recorded_at', { ascending: true })

  // Agrupa por funcionário e calcula horas trabalhadas, com as correções aprovadas
  const adjustments = await approvedAdjustments({ companyId: req.employee.company_id }, start, end)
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
    const days = groupByDay(applyAdjustments(recs, adjustments.filter(a => a.employee_id === empId)))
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
// GET /reports/team?month=2026-12 — espelho resumido de toda a equipe (com correções aprovadas)
// ?details=1 devolve também os dias de cada pessoa (para o PDF de todos)
// ----------------------------------------------------------------
router.get('/team', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const month = (req.query.month as string) ?? new Date().toISOString().slice(0, 7)
  if (!/^\d{4}-\d{2}$/.test(month)) {
    res.status(400).json({ error: 'Mês inválido' })
    return
  }
  const { data: employees } = await supabase
    .from('employees')
    .select('id')
    .eq('company_id', req.employee.company_id)
    .eq('is_active', true)
    .eq('tracks_time', true)
    .order('name')

  const mirrors = await Promise.all((employees ?? []).map(e => buildMirror(e.id, req.employee.company_id, month)))
  const withDetails = req.query.details === '1'
  res.json({
    month,
    employees: mirrors.filter(Boolean).map(m => ({
      employee: m!.employee,
      schedule: m!.schedule,
      summary:  m!.summary,
      ...(withDetails ? { days: m!.days } : {}),
    })),
  })
})

export default router
