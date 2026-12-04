import { Router, Request, Response } from 'express'
import { z } from 'zod'
import { requireAuth, requireRole } from '../../shared/middleware/auth'
import { supabase } from '../../config/supabase'

const router = Router()

// GET /company/settings — configurações da empresa que a pessoa está vendo
router.get('/settings', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const { data, error } = await supabase
    .from('companies').select('id, name, employee_balance_view').eq('id', req.employee.company_id).single()
  if (error || !data) {
    res.status(500).json({ error: 'Erro ao buscar configurações' })
    return
  }
  res.json(data)
})

const SettingsSchema = z.object({
  employee_balance_view: z.enum(['all', 'overtime', 'deficit', 'hidden', 'punches_only']),
})

// PATCH /company/settings — gestores e administradores alteram
router.patch('/settings', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const parsed = SettingsSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Opção inválida' })
    return
  }
  const { error } = await supabase.from('companies').update(parsed.data).eq('id', req.employee.company_id)
  if (error) {
    res.status(500).json({ error: 'Erro ao salvar configurações' })
    return
  }
  res.json({ message: 'Configurações salvas' })
})

export default router
