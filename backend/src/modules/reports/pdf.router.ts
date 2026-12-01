import { Router, Request, Response } from 'express'
import { requireAuth, requireRole } from '../../shared/middleware/auth'
import { supabase as supabaseAdmin } from '../../config/supabase'
import { generateMirrorPdf } from './pdf.service'

const router = Router()

// GET /api/reports/mirror/pdf?employee_id=...&month=YYYY-MM
router.get('/mirror/pdf', requireAuth, requireRole('admin', 'manager'), async (req: Request, res: Response) => {
  const { employee_id, month } = req.query as { employee_id?: string; month?: string }

  if (!employee_id || !month || !/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ error: 'employee_id e month (YYYY-MM) são obrigatórios' })
  }

  const companyId = (req as any).employee.company_id
  const startDate = `${month}-01`
  const endDate   = new Date(new Date(startDate).setMonth(new Date(startDate).getMonth() + 1))
    .toISOString().split('T')[0]

  const [empRes, recordsRes, adjRes] = await Promise.all([
    supabaseAdmin
      .from('employees')
      .select('id, full_name, cpf, position, department, work_schedules(name, expected_daily_hours)')
      .eq('id', employee_id)
      .eq('company_id', companyId)
      .single(),
    supabaseAdmin
      .from('time_records')
      .select('*')
      .eq('employee_id', employee_id)
      .eq('company_id', companyId)
      .gte('recorded_at', startDate)
      .lt('recorded_at', endDate)
      .order('recorded_at'),
    supabaseAdmin
      .from('time_adjustments')
      .select('*')
      .eq('employee_id', employee_id)
      .eq('company_id', companyId)
      .eq('status', 'approved')
      .gte('requested_time', startDate)
      .lt('requested_time', endDate),
  ])

  if (empRes.error || !empRes.data) {
    return res.status(404).json({ error: 'Funcionário não encontrado' })
  }

  const emp  = empRes.data as any
  const recs = recordsRes.data ?? []
  const adjs = adjRes.data ?? []

  // Build daily map
  const days: Record<string, { records: any[]; worked_minutes: number | null }> = {}
  for (const r of recs) {
    const day = r.recorded_at.split('T')[0]
    if (!days[day]) days[day] = { records: [], worked_minutes: null }
    days[day].records.push(r)
  }

  // Compute worked minutes per day (pair entry/exit)
  let totalMinutes = 0
  for (const [, day] of Object.entries(days)) {
    const sorted = day.records.sort(
      (a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
    )
    let mins = 0
    for (let i = 0; i < sorted.length - 1; i += 2) {
      mins += (new Date(sorted[i + 1].recorded_at).getTime() - new Date(sorted[i].recorded_at).getTime()) / 60000
    }
    day.worked_minutes = mins > 0 ? mins : null
    totalMinutes += mins
  }

  const daysWorked       = Object.keys(days).length
  const totalWorkedHours = +(totalMinutes / 60).toFixed(1)
  const workingDays      = getWorkingDays(month)
  const dailyHours       = emp.work_schedules?.expected_daily_hours ?? 8
  const expectedHours    = workingDays * dailyHours
  const balanceH         = +(totalWorkedHours - expectedHours).toFixed(1)
  const balanceLabel     = balanceH >= 0 ? `+${balanceH}h` : `${balanceH}h`

  const mirrorData = {
    employee:    { name: emp.full_name, cpf: emp.cpf, position: emp.position, department: emp.department },
    period:      { month },
    schedule:    emp.work_schedules ? { name: emp.work_schedules.name, expected_hours: dailyHours } : null,
    summary:     { days_worked: daysWorked, total_worked_hours: totalWorkedHours, expected_hours: expectedHours, balance_label: balanceLabel },
    days,
    adjustments: adjs,
  }

  try {
    const pdfBuffer = await generateMirrorPdf(mirrorData)
    const filename  = `espelho-ponto-${emp.full_name.replace(/\s+/g, '-')}-${month}.pdf`
    res.set({
      'Content-Type':        'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length':      pdfBuffer.length,
    })
    res.end(pdfBuffer)
  } catch (err) {
    console.error('PDF generation error:', err)
    res.status(500).json({ error: 'Erro ao gerar PDF' })
  }
})

function getWorkingDays(month: string): number {
  const [y, m] = month.split('-').map(Number)
  const daysInMonth = new Date(y, m, 0).getDate()
  let count = 0
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(y, m - 1, d).getDay()
    if (dow !== 0 && dow !== 6) count++
  }
  return count
}

export default router
