import { Request, Response, NextFunction } from 'express'
import { supabase } from '../../config/supabase'

declare global {
  namespace Express {
    interface Request {
      platformUserId?: string
    }
  }
}

async function userFromToken(req: Request) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) return null
  const { data: { user } } = await supabase.auth.getUser(header.slice(7))
  return user
}

export async function isPlatformAdmin(userId: string) {
  const { data } = await supabase.from('platform_admins').select('user_id').eq('user_id', userId).maybeSingle()
  return !!data
}

/** Dono da plataforma: pode cadastrar empresas. Não depende de ser funcionário de uma empresa. */
export async function requirePlatformAdmin(req: Request, res: Response, next: NextFunction) {
  const user = await userFromToken(req)
  if (!user) {
    res.status(401).json({ error: 'Token inválido ou expirado' })
    return
  }
  if (!(await isPlatformAdmin(user.id))) {
    res.status(403).json({ error: 'Acesso restrito ao dono da plataforma' })
    return
  }
  req.platformUserId = user.id
  next()
}

export async function optionalUser(req: Request) {
  return userFromToken(req)
}

/** Endereço do painel para os links de e-mail (convite e senha). */
export function panelUrl(req: Request) {
  return process.env.ADMIN_URL ?? req.headers.origin ?? 'http://localhost:3000'
}
