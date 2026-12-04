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
    .select('id, name, cpf, role, department, position, phone, hire_date, is_active, avatar_url, tracks_time')
    .eq('company_id', req.employee.company_id)
    .order('name')

  if (error) {
    res.status(500).json({ error: 'Erro ao buscar funcionários' })
    return
  }

  // O dono da plataforma não aparece na equipe das empresas
  const { data: owners } = await supabase.from('platform_admins').select('user_id')
  const ownerIds = new Set((owners ?? []).map(o => o.user_id))
  const team = (data ?? []).filter(e => !ownerIds.has(e.id))

  // "Já entrou alguma vez" fica no Auth; só devolve a informação das pessoas desta empresa
  const ids = new Set(team.map(e => e.id))
  const signedIn = new Set<string>()
  const { data: authList } = await supabase.auth.admin.listUsers({ perPage: 1000 })
  for (const u of authList?.users ?? []) if (ids.has(u.id) && u.last_sign_in_at) signedIn.add(u.id)

  // Jornada atual de cada pessoa
  const { data: links } = await supabase.from('employee_schedules').select('employee_id, schedule_id')
    .is('ends_at', null).in('employee_id', team.map(e => e.id))
  const scheduleOf = new Map((links ?? []).map(l => [l.employee_id, l.schedule_id]))

  res.json({ employees: team.map(e => ({ ...e, has_access: signedIn.has(e.id), schedule_id: scheduleOf.get(e.id) ?? null })) })
})

// POST /employees/:id/send-access — e-mail para a pessoa criar (ou trocar) a senha
router.post('/:id/send-access', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const { data: employee } = await supabase
    .from('employees')
    .select('id, name')
    .eq('id', req.params.id)
    .eq('company_id', req.employee.company_id)
    .eq('is_active', true)
    .maybeSingle()
  if (!employee) {
    res.status(404).json({ error: 'Funcionário não encontrado ou inativo' })
    return
  }

  const { data: authUser } = await supabase.auth.admin.getUserById(employee.id)
  const email = authUser?.user?.email
  if (!email) {
    res.status(404).json({ error: 'Este funcionário não tem e-mail cadastrado' })
    return
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${panelUrl(req)}/auth/callback` })
  if (error) {
    const limited = /rate|limit|seconds|security purposes/i.test(error.message)
    res.status(limited ? 429 : 500).json({
      error: limited ? 'Limite de envio de e-mails atingido. Tente de novo mais tarde.' : 'Erro ao enviar o e-mail: ' + error.message,
    })
    return
  }

  res.json({ message: 'E-mail enviado', email })
})

// GET /employees/me — perfil do funcionário logado
router.get('/me', requireAuth, async (req: Request, res: Response) => {
  res.json(req.self)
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
  const allowedFields = ['name', 'department', 'position', 'phone', 'role', 'is_active', 'tracks_time']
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

// PUT /employees/:id/schedule — troca a jornada a partir de hoje (o histórico anterior é mantido)
router.put('/:id/schedule', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const scheduleId = req.body?.schedule_id ?? null
  const { data: employee } = await supabase.from('employees').select('id')
    .eq('id', req.params.id).eq('company_id', req.employee.company_id).maybeSingle()
  if (!employee) { res.status(404).json({ error: 'Funcionário não encontrado' }); return }
  if (scheduleId) {
    const { data: schedule } = await supabase.from('work_schedules').select('id')
      .eq('id', scheduleId).eq('company_id', req.employee.company_id).eq('is_active', true).maybeSingle()
    if (!schedule) { res.status(404).json({ error: 'Jornada não encontrada' }); return }
  }
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
  const yesterday = new Date(Date.now() - 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
  // Vínculo que começou hoje é substituído; anterior é encerrado ontem
  await supabase.from('employee_schedules').delete().eq('employee_id', employee.id).is('ends_at', null).eq('starts_at', today)
  await supabase.from('employee_schedules').update({ ends_at: yesterday }).eq('employee_id', employee.id).is('ends_at', null)
  if (scheduleId) {
    const { error } = await supabase.from('employee_schedules').insert({ employee_id: employee.id, schedule_id: scheduleId, starts_at: today })
    if (error) { res.status(500).json({ error: 'Erro ao definir jornada' }); return }
  }
  res.json({ message: 'ok' })
})

export default router
