import { Router, Request, Response } from 'express'
import { z } from 'zod'
import { requireAuth, requireRole } from '../../shared/middleware/auth'
import { supabase } from '../../config/supabase'
import { generateQrImage, generateQrToken } from './qr.service'

const router = Router()

const LocationSchema = z.object({
  name:            z.string().min(1).max(100),
  address:         z.string().optional(),
  latitude:        z.number().min(-90).max(90).optional(),
  longitude:       z.number().min(-180).max(180).optional(),
  geofence_radius: z.number().int().min(10).max(5000).default(150),
  qr_type:         z.enum(['static', 'dynamic']).default('static'),
  qr_ttl_minutes:  z.number().int().min(1).max(60).default(5),
})

const QrTypeSchema = z.object({
  qr_type:        z.enum(['static', 'dynamic']),
  qr_ttl_minutes: z.number().int().min(1).max(60).optional(),
})

// GET /locations — listar locais da empresa
router.get('/', requireAuth, async (req: Request, res: Response) => {
  const { data, error } = await supabase
    .from('locations')
    .select('id, name, address, latitude, longitude, geofence_radius, qr_type, qr_ttl_minutes, is_active')
    .eq('company_id', req.employee.company_id)
    .order('name')

  if (error) {
    res.status(500).json({ error: 'Erro ao buscar locais' })
    return
  }

  res.json({ locations: data })
})

// POST /locations — criar novo local (manager/admin)
router.post('/', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const parsed = LocationSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos', details: parsed.error.flatten() })
    return
  }

  const { data, error } = await supabase
    .from('locations')
    .insert({ ...parsed.data, company_id: req.employee.company_id })
    .select()
    .single()

  if (error) {
    res.status(500).json({ error: 'Erro ao criar local' })
    return
  }

  res.status(201).json(data)
})

// GET /locations/:id/qr — retorna a imagem do QR Code em base64
router.get('/:id/qr', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const { data: location, error } = await supabase
    .from('locations')
    .select('*')
    .eq('id', req.params.id)
    .eq('company_id', req.employee.company_id)
    .eq('is_active', true)
    .single()

  if (error || !location) {
    res.status(404).json({ error: 'Local não encontrado' })
    return
  }

  const qrBase64 = await generateQrImage(location, { format: 'base64', width: 400 })
  const token    = generateQrToken(location)

  res.json({
    locationId:    location.id,
    locationName:  location.name,
    qrType:        location.qr_type,
    qrTtlMinutes:  location.qr_ttl_minutes,
    qrImageBase64: qrBase64,
    // Para QR dinâmico: o frontend precisa fazer polling e atualizar a imagem
    refreshAt:     location.qr_type === 'dynamic'
      ? new Date(Date.now() + location.qr_ttl_minutes * 60 * 1000).toISOString()
      : null,
  })
})

// PATCH /locations/:id/qr-type — QR fixo (impresso) ou que muda sozinho (tela no local)
router.patch('/:id/qr-type', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const parsed = QrTypeSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Dados inválidos' })
    return
  }
  const { data, error } = await supabase
    .from('locations')
    .update(parsed.data)
    .eq('id', req.params.id)
    .eq('company_id', req.employee.company_id)
    .select('id, name, address, latitude, longitude, geofence_radius, qr_type, qr_ttl_minutes, is_active')
    .single()
  if (error || !data) {
    res.status(404).json({ error: 'Local não encontrado' })
    return
  }
  res.json({ location: data })
})

// PATCH /locations/:id/deactivate — desativar QR (admin)
router.patch('/:id/deactivate', requireAuth, requireRole('admin'), async (req: Request, res: Response) => {
  const { error } = await supabase
    .from('locations')
    .update({ is_active: false })
    .eq('id', req.params.id)
    .eq('company_id', req.employee.company_id)

  if (error) {
    res.status(500).json({ error: 'Erro ao desativar local' })
    return
  }

  res.json({ message: 'Local desativado com sucesso' })
})

// DELETE /locations/:id — exclui local sem batidas (com batidas, só desativar: o histórico precisa ser guardado)
router.delete('/:id', requireAuth, requireRole('manager', 'admin'), async (req: Request, res: Response) => {
  const { data: location } = await supabase
    .from('locations').select('id').eq('id', req.params.id).eq('company_id', req.employee.company_id).maybeSingle()
  if (!location) {
    res.status(404).json({ error: 'Local não encontrado' })
    return
  }

  const { count } = await supabase
    .from('time_records').select('id', { count: 'exact', head: true }).eq('location_id', location.id)
  if (count) {
    res.status(409).json({ error: 'Este local já tem batidas registradas e o histórico precisa ser guardado. Use "Desativar" para ele parar de funcionar.' })
    return
  }

  const { error } = await supabase.from('locations').delete().eq('id', location.id).eq('company_id', req.employee.company_id)
  if (error) {
    res.status(500).json({ error: 'Erro ao excluir local' })
    return
  }
  res.json({ message: 'Local excluído' })
})

export default router
