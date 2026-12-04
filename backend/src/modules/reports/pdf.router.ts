import { Router, Request, Response } from 'express'
import { requireAuth, requireRole } from '../../shared/middleware/auth'
import { generateMirrorPdf } from './pdf.service'
import { buildMirror } from './mirror.service'

const router = Router()

// GET /api/reports/mirror/pdf?employee_id=...&month=YYYY-MM
router.get('/mirror/pdf', requireAuth, requireRole('admin', 'manager'), async (req: Request, res: Response) => {
  const { employee_id, month } = req.query as { employee_id?: string; month?: string }

  if (!employee_id || !month || !/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ error: 'employee_id e month (YYYY-MM) são obrigatórios' })
  }

  const mirror = await buildMirror(employee_id, req.employee.company_id, month)
  if (!mirror) {
    return res.status(404).json({ error: 'Funcionário não encontrado' })
  }

  const dailyHours = mirror.schedule?.expected_hours ?? 8
  try {
    const pdfBuffer = await generateMirrorPdf({
      employee:    { name: mirror.employee.name, cpf: mirror.employee.cpf ?? undefined, position: mirror.employee.position ?? undefined, department: mirror.employee.department ?? undefined },
      period:      { month },
      schedule:    mirror.schedule ? { name: mirror.schedule.name, expected_hours: dailyHours } : null,
      summary:     mirror.summary,
      days:        mirror.days,
      adjustments: mirror.adjustments,
    })
    const filename = `espelho-ponto-${mirror.employee.name.replace(/\s+/g, '-')}-${month}.pdf`
    res.set({
      'Content-Type':        'application/pdf',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(filename)}"`,
      'Content-Length':      pdfBuffer.length,
    })
    res.end(pdfBuffer)
  } catch (err) {
    console.error('PDF generation error:', err)
    res.status(500).json({ error: 'Erro ao gerar PDF' })
  }
})

export default router
