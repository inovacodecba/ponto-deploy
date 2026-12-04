import { Router, Request, Response } from 'express'
import { z } from 'zod'
import { supabase } from '../../config/supabase'
import { isPlatformAdmin, optionalUser, panelUrl, requirePlatformAdmin } from '../../shared/middleware/platform'

const router = Router()

// GET /platform/me — empresas que a pessoa pode ver e qual está vendo agora.
// Dono da plataforma: todas (e a área "Empresas"). Gestor com acesso extra: a própria + as liberadas.
router.get('/me', async (req: Request, res: Response) => {
  const user = await optionalUser(req)
  if (!user) {
    res.json({ isPlatformAdmin: false })
    return
  }
  const owner = await isPlatformAdmin(user.id)
  const { data: self } = await supabase.from('employees').select('company_id').eq('id', user.id).maybeSingle()

  let companies: { id: string; name: string }[] = []
  let activeId: string | null = null
  if (owner) {
    const [{ data: all }, { data: platform }] = await Promise.all([
      supabase.from('companies').select('id, name').order('name'),
      supabase.from('platform_admins').select('active_company_id').eq('user_id', user.id).single(),
    ])
    companies = all ?? []
    activeId = platform?.active_company_id ?? self?.company_id ?? null
  } else {
    const [{ data: access }, { data: active }] = await Promise.all([
      supabase.from('company_access').select('company_id').eq('user_id', user.id),
      supabase.from('active_company').select('company_id').eq('user_id', user.id).maybeSingle(),
    ])
    const ids = [self?.company_id, ...(access ?? []).map(a => a.company_id)].filter(Boolean) as string[]
    if (ids.length > 1) {
      const { data } = await supabase.from('companies').select('id, name').in('id', ids).order('name')
      companies = data ?? []
    }
    activeId = active && ids.includes(active.company_id) ? active.company_id : self?.company_id ?? null
  }
  res.json({ isPlatformAdmin: owner, activeCompany: companies.find(c => c.id === activeId) ?? null, companies })
})

// POST /platform/active-company — escolhe qual empresa ver no painel
router.post('/active-company', async (req: Request, res: Response) => {
  const user = await optionalUser(req)
  if (!user) {
    res.status(401).json({ error: 'Token inválido ou expirado' })
    return
  }
  const companyId = typeof req.body?.company_id === 'string' ? req.body.company_id : ''
  const { data: company } = await supabase.from('companies').select('id, name').eq('id', companyId).maybeSingle()
  if (!company) {
    res.status(404).json({ error: 'Empresa não encontrada' })
    return
  }

  if (await isPlatformAdmin(user.id)) {
    const { error } = await supabase.from('platform_admins').update({ active_company_id: company.id }).eq('user_id', user.id)
    if (error) { res.status(500).json({ error: 'Erro ao trocar de empresa' }); return }
    res.json({ activeCompany: company })
    return
  }

  const { data: self } = await supabase.from('employees').select('company_id').eq('id', user.id).maybeSingle()
  if (self?.company_id === company.id) {
    await supabase.from('active_company').delete().eq('user_id', user.id)
    res.json({ activeCompany: company })
    return
  }
  const { data: access } = await supabase
    .from('company_access').select('role').eq('user_id', user.id).eq('company_id', company.id).maybeSingle()
  if (!access) {
    res.status(403).json({ error: 'Sem acesso a esta empresa' })
    return
  }
  const { error } = await supabase.from('active_company').upsert({ user_id: user.id, company_id: company.id })
  if (error) { res.status(500).json({ error: 'Erro ao trocar de empresa' }); return }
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
