import { Router, Request, Response } from 'express'
import { z } from 'zod'
import { requireAuth } from '../../shared/middleware/auth'
import { processPunch } from './punch.service'
import { supabase } from '../../config/supabase'

const router = Router()

// Schema de validação do body
const PunchSchema = z.object({
  qrToken:    z.string().min(1),
  locationId: z.string().uuid(),
  deviceId:   z.string().min(1),
  deviceOs:   z.enum(['ios', 'android']),
  appVersion: z.string(),
  gps: z.object({
    latitude:  z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracy:  z.number().positive(),
    isMocked:  z.boolean().optional(),
  }).optional(),
})

// POST /time-records/punch — bater ponto via QR Code
router.post('/punch', requireAuth, async (req: Request, res: Response) => {
  const parsed = PunchSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos', details: parsed.error.flatten() })
    return
  }

  if (req.self.tracks_time === false) {
    res.status(403).json({ error: 'Seu cadastro não registra ponto. Fale com o administrador.' })
    return
  }

  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ??
    req.socket.remoteAddress ??
    'unknown'

  const result = await processPunch(req.self, parsed.data, clientIp)

  if (!result.success) {
    res.status(422).json({ error: result.message, status: result.status })
    return
  }

  res.status(201).json(result)
})

// GET /time-records/today — batidas do funcionário hoje
router.get('/today', requireAuth, async (req: Request, res: Response) => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const { data, error } = await supabase
    .from('time_records')
    .select('id, recorded_at, punch_type, location_id, status, record_hash, locations(name)')
    .eq('employee_id', req.self.id)
    .gte('recorded_at', today.toISOString())
    .order('recorded_at', { ascending: true })

  if (error) {
    res.status(500).json({ error: 'Erro ao buscar registros' })
    return
  }

  res.json({ records: data })
})

// GET /time-records/history?month=2026-12 — histórico mensal
router.get('/history', requireAuth, async (req: Request, res: Response) => {
  const month = (req.query.month as string) ?? new Date().toISOString().slice(0, 7)
  const [year, mon] = month.split('-').map(Number)

  const start = new Date(year, mon - 1, 1)
  const end   = new Date(year, mon, 0, 23, 59, 59)

  const { data, error } = await supabase
    .from('time_records')
    .select('id, recorded_at, punch_type, status, record_hash, locations(name)')
    .eq('employee_id', req.self.id)
    .gte('recorded_at', start.toISOString())
    .lte('recorded_at', end.toISOString())
    .order('recorded_at', { ascending: true })

  if (error) {
    res.status(500).json({ error: 'Erro ao buscar histórico' })
    return
  }

  res.json({ month, records: data })
})

export default router
