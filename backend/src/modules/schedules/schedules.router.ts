import { Router, Request, Response } from 'express'
import { z } from 'zod'
import { requireAuth, requireRole } from '../../shared/middleware/auth'
import { supabase } from '../../config/supabase'

const router = Router()

const time = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Horário inválido')
const ScheduleSchema = z.object({
  name:        z.string().trim().min(2).max(60),
  entry_time:  time,
  exit_time:   time,
  break_start: time.nullable().optional(),
  break_end:   time.nullable().optional(),
  work_days:   z.array(z.number().int().min(1).max(7)).min(1),
})

const minutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }

/** Horas por dia = saída − entrada − intervalo. */
function dailyHours(s: z.infer<typeof ScheduleSchema>) {
  let total = minutes(s.exit_time) - minutes(s.entry_time)
  if (s.break_start && s.break_end) total -= minutes(s.break_end) - minutes(s.break_start)
  return +(total / 60).toFixed(2)
}

function validate(s: z.infer<typeof ScheduleSchema>) {
  if (minutes(s.exit_time) <= minutes(s.entry_time)) return 'A saída precisa ser depois da entrada.'
  if ((s.break_start && !s.break_end) || (!s.break_start && s.break_end)) return 'Preencha início e fim do intervalo.'
  if (s.break_start && s.break_end) {
    if (minutes(s.break_end) <= minutes(s.break_start)) return 'O fim do intervalo precisa ser depois do início.'
    if (minutes(s.break_start) < minutes(s.entry_time) || minutes(s.break_end) > minutes(s.exit_time)) return 'O intervalo precisa estar dentro do horário de trabalho.'
  }
  if (dailyHours(s) > 10) return 'A jornada passa de 10 horas por dia (limite da CLT com horas extras).'
  return null
}

// GET /schedules — jornadas da empresa, com quantas pessoas usam cada uma
router.get('/', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const [{ data: schedules, error }, { data: links }] = await Promise.all([
    supabase.from('work_schedules').select('id, name, entry_time, exit_time, break_start, break_end, expected_hours, work_days, is_active')
      .eq('company_id', req.employee.company_id).eq('is_active', true).order('name'),
    supabase.from('employee_schedules').select('schedule_id, employees!inner(company_id)').is('ends_at', null)
      .eq('employees.company_id', req.employee.company_id),
  ])
  if (error) { res.status(500).json({ error: 'Erro ao buscar jornadas' }); return }
  const counts = new Map<string, number>()
  for (const l of links ?? []) counts.set(l.schedule_id, (counts.get(l.schedule_id) ?? 0) + 1)
  res.json({ schedules: (schedules ?? []).map(s => ({ ...s, employees_count: counts.get(s.id) ?? 0 })) })
})

// POST /schedules
router.post('/', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const parsed = ScheduleSchema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: 'Dados inválidos' }); return }
  const problem = validate(parsed.data)
  if (problem) { res.status(400).json({ error: problem }); return }
  const { data, error } = await supabase.from('work_schedules').insert({
    ...parsed.data, type: 'fixed', tolerance_min: 10, expected_hours: dailyHours(parsed.data), company_id: req.employee.company_id,
  }).select('id').single()
  if (error) { res.status(500).json({ error: 'Erro ao criar jornada' }); return }
  res.status(201).json(data)
})

// PATCH /schedules/:id
router.patch('/:id', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const parsed = ScheduleSchema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: 'Dados inválidos' }); return }
  const problem = validate(parsed.data)
  if (problem) { res.status(400).json({ error: problem }); return }
  const { error } = await supabase.from('work_schedules')
    .update({ ...parsed.data, expected_hours: dailyHours(parsed.data) })
    .eq('id', req.params.id).eq('company_id', req.employee.company_id)
  if (error) { res.status(500).json({ error: 'Erro ao salvar jornada' }); return }
  res.json({ message: 'ok' })
})

// DELETE /schedules/:id — arquiva (o histórico de quem já usou continua valendo)
router.delete('/:id', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const { count } = await supabase.from('employee_schedules').select('id', { count: 'exact', head: true })
    .eq('schedule_id', req.params.id).is('ends_at', null)
  if (count) { res.status(409).json({ error: 'Há funcionários usando esta jornada. Troque a jornada deles antes de excluir.' }); return }
  const { error } = await supabase.from('work_schedules').update({ is_active: false })
    .eq('id', req.params.id).eq('company_id', req.employee.company_id)
  if (error) { res.status(500).json({ error: 'Erro ao excluir jornada' }); return }
  res.json({ message: 'ok' })
})

export default router
