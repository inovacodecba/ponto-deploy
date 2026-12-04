import { Request, Response, NextFunction } from 'express'
import { supabase } from '../../config/supabase'
import type { Employee } from '../types'

// Estende o Request do Express para carregar o employee autenticado
declare global {
  namespace Express {
    interface Request {
      /** Escopo das telas de gestão: para o dono da plataforma, a empresa que ele escolheu ver. */
      employee: Employee
      /** A própria pessoa, sempre na empresa real dela (bater ponto, histórico, perfil). */
      self: Employee
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token de autenticação ausente' })
    return
  }

  const token = authHeader.split(' ')[1]

  // Verifica o JWT do Supabase Auth
  const { data: { user }, error } = await supabase.auth.getUser(token)

  if (error || !user) {
    res.status(401).json({ error: 'Token inválido ou expirado' })
    return
  }

  // Carrega os dados do funcionário
  const { data: employee, error: empError } = await supabase
    .from('employees')
    .select('*')
    .eq('id', user.id)
    .eq('is_active', true)
    .single()

  if (empError || !employee) {
    res.status(403).json({ error: 'Funcionário não encontrado ou inativo' })
    return
  }

  req.self = employee as Employee
  req.employee = employee as Employee

  const { data: platform } = await supabase
    .from('platform_admins')
    .select('active_company_id')
    .eq('user_id', user.id)
    .maybeSingle()
  if (platform?.active_company_id) {
    req.employee = { ...req.self, company_id: platform.active_company_id, role: 'admin' }
  } else {
    // Gestor com acesso a outra empresa e que escolheu vê-la
    const { data: active } = await supabase.from('active_company').select('company_id').eq('user_id', user.id).maybeSingle()
    if (active) {
      const { data: access } = await supabase
        .from('company_access').select('role').eq('user_id', user.id).eq('company_id', active.company_id).maybeSingle()
      if (access) req.employee = { ...req.self, company_id: active.company_id, role: access.role as Employee['role'] }
    }
  }

  next()
}

export function requireRole(...roles: Array<'employee' | 'manager' | 'admin'>) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!roles.includes(req.employee.role)) {
      res.status(403).json({ error: 'Permissão insuficiente' })
      return
    }
    next()
  }
}
