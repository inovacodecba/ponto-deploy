import { Router, Request, Response } from 'express'
import { supabase } from '../../config/supabase'

const router = Router()

// POST /api/auth/admin-login
// Gera um token de login via service role (sem e-mail, sem senha)
// Válido apenas para employees com role='admin'
router.post('/admin-login', async (req: Request, res: Response) => {
  const { email } = req.body ?? {}
  if (!email || typeof email !== 'string') {
    return res.status(400).json({ error: 'E-mail obrigatório' })
  }

  // Buscar usuário pelo e-mail via admin API
  const { data: userData, error: userErr } = await supabase.auth.admin.getUserByEmail(email.trim())
  if (userErr || !userData?.user) {
    return res.status(403).json({ error: 'Usuário não encontrado' })
  }

  const userId = userData.user.id

  // Verificar se é admin na tabela employees
  const { data: emp, error: empErr } = await supabase
    .from('employees')
    .select('role')
    .eq('id', userId)
    .eq('role', 'admin')
    .single()

  if (empErr || !emp) {
    return res.status(403).json({ error: 'Acesso negado: não é administrador' })
  }

  // Gerar magic link token server-side (não envia e-mail)
  const { data: linkData, error: linkErr } = await supabase.auth.admin.generateLink({
    type: 'magiclink',
    email: email.trim(),
  })

  if (linkErr || !linkData?.properties?.hashed_token) {
    console.error('generateLink error:', linkErr)
    return res.status(500).json({ error: 'Erro ao gerar token de acesso' })
  }

  return res.json({ token_hash: linkData.properties.hashed_token })
})

export default router
