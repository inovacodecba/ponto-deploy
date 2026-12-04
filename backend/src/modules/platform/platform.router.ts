import { Router, Request, Response } from 'express'
import { z } from 'zod'
import { supabase } from '../../config/supabase'
import { isPlatformAdmin, optionalUser, panelUrl, requirePlatformAdmin } from '../../shared/middleware/platform'

const router = Router()

// GET /platform/me — diz ao painel se mostra "Empresas" e qual empresa o dono está vendo
router.get('/me', async (req: Request, res: Response) => {
  const user = await optionalUser(req)
  if (!user || !(await isPlatformAdmin(user.id))) {
    res.json({ isPlatformAdmin: false })
    return
  }
  const [platformRes, selfRes, companiesRes] = await Promise.all([
    supabase.from('platform_admins').select('active_company_id').eq('user_id', user.id).single(),
    supabase.from('employees').select('company_id').eq('id', user.id).maybeSingle(),
    supabase.from('companies').select('id, name').order('name'),
  ])
  const activeId = platformRes.data?.active_company_id ?? selfRes.data?.company_id ?? null
  const companies = companiesRes.data ?? []
  res.json({ isPlatformAdmin: true, activeCompany: companies.find(c => c.id === activeId) ?? null, companies })
})

// POST /platform/active-company — escolhe qual empresa o dono vê no painel
router.post('/active-company', requirePlatformAdmin, async (req: Request, res: Response) => {
  const companyId = typeof req.body?.company_id === 'string' ? req.body.company_id : ''
  const { data: company } = await supabase.from('companies').select('id, name').eq('id', companyId).maybeSingle()
  if (!company) {
    res.status(404).json({ error: 'Empresa não encontrada' })
    return
  }
  const { error } = await supabase.from('platform_admins').update({ active_company_id: company.id }).eq('user_id', req.platformUserId!)
  if (error) {
    res.status(500).json({ error: 'Erro ao trocar de empresa' })
    return
  }
  res.json({ activeCompany: company })
})

// GET /platform/companies — todas as empresas, com o admin de cada uma
router.get('/companies', requirePlatformAdmin, async (_req: Request, res: Response) => {
  const [companiesRes, employeesRes] = await Promise.all([
    supabase.from('companies').select('id, name, cnpj, is_active, created_at').order('created_at', { ascending: false }),
    supabase.from('employees').select('id, company_id, name, role, is_active'),
  ])
  // O dono da plataforma não aparece como parte da equipe de nenhuma empresa
  const { data: owners } = await supabase.from('platform_admins').select('user_id')
  const ownerIds = new Set((owners ?? []).map(o => o.user_id))
  if (companiesRes.error || employeesRes.error) {
    res.status(500).json({ error: 'Erro ao buscar empresas' })
    return
  }

  const employees = (employeesRes.data ?? []).filter(e => !ownerIds.has(e.id))
  const adminIds = employees.filter(e => e.role === 'admin').map(e => e.id)

  // E-mail e se já criou a senha (convite aceito) ficam no Auth
  const authInfo = new Map<string, { email?: string; accepted: boolean }>()
  await Promise.all(adminIds.map(async id => {
    const { data } = await supabase.auth.admin.getUserById(id)
    if (data?.user) authInfo.set(id, { email: data.user.email, accepted: !!data.user.last_sign_in_at })
  }))

  const companies = (companiesRes.data ?? []).map(c => {
    const staff = employees.filter(e => e.company_id === c.id)
    return {
      ...c,
      active_employees: staff.filter(e => e.is_active).length,
      admins: staff
        .filter(e => e.role === 'admin')
        .map(e => ({ id: e.id, name: e.name, email: authInfo.get(e.id)?.email ?? null, invite_accepted: authInfo.get(e.id)?.accepted ?? false })),
    }
  })

  res.json({ companies })
})

const CreateCompanySchema = z.object({
  name:        z.string().trim().min(2).max(120),
  cnpj:        z.string().regex(/^\d{14}$/, 'CNPJ deve ter 14 números').optional(),
  admin_name:  z.string().trim().min(2).max(120),
  admin_email: z.string().trim().toLowerCase().email(),
})

// POST /platform/companies — cria a empresa e convida o primeiro administrador
router.post('/companies', requirePlatformAdmin, async (req: Request, res: Response) => {
  const parsed = CreateCompanySchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos', details: parsed.error.flatten() })
    return
  }
  const { name, cnpj, admin_name, admin_email } = parsed.data

  if (cnpj) {
    const { data: existing } = await supabase.from('companies').select('id').eq('cnpj', cnpj).maybeSingle()
    if (existing) {
      res.status(409).json({ error: 'Já existe uma empresa com este CNPJ' })
      return
    }
  }

  const { data: company, error: companyErr } = await supabase
    .from('companies')
    .insert({ name, cnpj: cnpj ?? null })
    .select('id, name')
    .single()
  if (companyErr || !company) {
    res.status(500).json({ error: 'Erro ao criar empresa' })
    return
  }

  const { data: invite, error: inviteErr } = await supabase.auth.admin.inviteUserByEmail(admin_email, {
    data: { name: admin_name },
    redirectTo: `${panelUrl(req)}/auth/callback`,
  })
  if (inviteErr || !invite.user) {
    await supabase.from('companies').delete().eq('id', company.id)
    const taken = /already|registered|exists/i.test(inviteErr?.message ?? '')
    res.status(taken ? 409 : 500).json({
      error: taken ? 'Este e-mail já tem cadastro no Ponto Code. Use outro e-mail.' : 'Erro ao enviar o convite: ' + inviteErr?.message,
    })
    return
  }

  const { error: empErr } = await supabase
    .from('employees')
    .insert({ id: invite.user.id, company_id: company.id, name: admin_name, role: 'admin' })
  if (empErr) {
    await supabase.auth.admin.deleteUser(invite.user.id)
    await supabase.from('companies').delete().eq('id', company.id)
    res.status(500).json({ error: 'Erro ao cadastrar o administrador' })
    return
  }

  res.status(201).json({ company, message: 'Empresa criada. Convite enviado.' })
})

export default router
