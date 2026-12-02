import { Router, Request, Response } from 'express'
import { z } from 'zod'
import { requireAuth, requireRole } from '../../shared/middleware/auth'
import { supabase } from '../../config/supabase'
import { panelUrl } from '../../shared/middleware/platform'

const router = Router()

const CreateEmployeeSchema = z.object({
  email:      z.string().email(),
  name:       z.string().min(2),
  cpf:        z.string().length(11).optional(),
  role:       z.enum(['employee', 'manager', 'admin']).default('employee'),
  department: z.string().optional(),
  position:   z.string().optional(),
  phone:      z.string().optional(),
  hire_date:  z.string().optional(),
  schedule_id: z.string().uuid().optional(),
})

// GET /employees — listar funcionários da empresa
router.get('/', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const { data, error } = await supabase
    .from('employees')
    .select('id, name, cpf, role, department, position, phone, hire_date, is_active, avatar_url')
    .eq('company_id', req.employee.company_id)
    .order('name')

  if (error) {
    res.status(500).json({ error: 'Erro ao buscar funcionários' })
    return
  }

  res.json({ employees: data })
})

// GET /employees/me — perfil do funcionário logado
router.get('/me', requireAuth, async (req: Request, res: Response) => {
  res.json(req.employee)
})

// POST /employees — cadastrar novo funcionário (admin)
router.post('/', requireAuth, requireRole('admin'), async (req: Request, res: Response) => {
  const parsed = CreateEmployeeSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos', details: parsed.error.flatten() })
    return
  }

  const { email, schedule_id, ...employeeData } = parsed.data

  // 1. Cria o usuário no Supabase Auth e envia convite por e-mail
  const { data: authUser, error: authErr } = await supabase.auth.admin.inviteUserByEmail(email, {
    data: { name: employeeData.name },
    redirectTo: `${panelUrl(req)}/auth/callback`,
  })

  if (authErr || !authUser.user) {
    res.status(500).json({ error: 'Erro ao criar usuário: ' + authErr?.message })
    return
  }

  // 2. Insere na tabela employees
  const { data: employee, error: empErr } = await supabase
    .from('employees')
    .insert({
      id:         authUser.user.id,
      company_id: req.employee.company_id,
      ...employeeData,
    })
    .select()
    .single()

  if (empErr) {
    // Rollback: remove o auth user se o insert falhar
    await supabase.auth.admin.deleteUser(authUser.user.id)
    res.status(500).json({ error: 'Erro ao cadastrar funcionário' })
    return
  }

  // 3. Vincula jornada se informada
  if (schedule_id) {
    await supabase.from('employee_schedules').insert({
      employee_id: employee.id,
      schedule_id,
      starts_at:   new Date().toISOString().slice(0, 10),
    })
  }

  res.status(201).json({ message: 'Funcionário cadastrado. Convite enviado por e-mail.', employee })
})

// PATCH /employees/:id — atualizar dados (admin/manager)
router.patch('/:id', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const allowedFields = ['name', 'department', 'position', 'phone', 'role', 'is_active']
  const updates: Record<string, unknown> = {}

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) updates[field] = req.body[field]
  }

  if (Object.keys(updates).length === 0) {
    res.status(400).json({ error: 'Nenhum campo para atualizar' })
    return
  }

  const { error } = await supabase
    .from('employees')
    .update(updates)
    .eq('id', req.params.id)
    .eq('company_id', req.employee.company_id)

  if (error) {
    res.status(500).json({ error: 'Erro ao atualizar funcionário' })
    return
  }

  res.json({ message: 'Funcionário atualizado com sucesso' })
})

export default router
