import { Router, Request, Response } from 'express'
import { supabase } from '../../config/supabase'

const router = Router()

// POST /api/auth/admin-login
// Autentica admin sem senha: gera magic link server-side, verifica o token
// server-side também e devolve a sessão completa ao frontend.
router.post('/admin-login', async (req: Request, res: Response) => {
  const { email } = req.body ?? {}
  if (!email || typeof email !== 'string') {
    return res.status(400).json({ error: 'E-mail obrigatório' })
  }

  const emailTrimmed = email.trim().toLowerCase()

  // 1. Buscar usuário pelo e-mail via admin API
  const { data: userData, error: userErr } =
    await supabase.auth.admin.getUserByEmail(emailTrimmed)

  if (userErr || !userData?.user) {
    return res.status(403).json({ error: 'Usuário não encontrado' })
  }

  const userId = userData.user.id

  // 2. Verificar se é admin na tabela employees
  const { data: emp, error: empErr } = await supabase
    .from('employees')
    .select('role')
    .eq('id', userId)
    .eq('role', 'admin')
    .single()

  if (empErr || !emp) {
    return res.status(403).json({ error: 'Acesso negado: não é administrador' })
  }

  // 3. Gerar magic link token server-side
  const { data: linkData, error: linkErr } =
    await supabase.auth.admin.generateLink({
      type: 'magiclink',
      email: emailTrimmed,
    })

  if (linkErr || !linkData?.properties?.hashed_token) {
    console.error('generateLink error:', linkErr)
    return res.status(500).json({ error: 'Erro ao gerar token: ' + linkErr?.message })
  }

  // 4. Verificar o token server-side (usando service role) → retorna sessão
  const { data: sessionData, error: sessionErr } =
    await (supabase.auth as any).verifyOtp({
      token_hash: linkData.properties.hashed_token,
      type: 'magiclink',
    })

  if (sessionErr || !sessionData?.session) {
    console.error('verifyOtp error:', sessionErr)
    return res.status(500).json({
      error: 'Erro ao criar sessão: ' + (sessionErr?.message ?? 'token inválido'),
    })
  }

  // 5. Retornar tokens ao frontend
  return res.json({
    access_token:  sessionData.session.access_token,
    refresh_token: sessionData.session.refresh_token,
  })
})

export default router
