import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'

import timeRecordsRouter from './modules/time-records/time-records.router'
import locationsRouter   from './modules/locations/locations.router'
import employeesRouter   from './modules/employees/employees.router'
import reportsRouter     from './modules/reports/reports.router'
import { missingConfig } from './config/supabase'
import pdfRouter         from './modules/reports/pdf.router'
import schedulesRouter   from './modules/schedules/schedules.router'
import companyRouter     from './modules/company/company.router'
import platformRouter    from './modules/platform/platform.router'

const app  = express()
const PORT = process.env.PORT ?? 3000

// ----------------------------------------------------------------
// Middlewares globais
// ----------------------------------------------------------------

app.set('trust proxy', 1)  // para capturar IP real via X-Forwarded-For

app.use(helmet())
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
  : []

app.use(cors({
  origin: (origin, callback) => {
    // Permite chamadas sem origin (mobile nativo, Postman em dev)
    if (!origin) return callback(null, true)
    if (allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      return callback(null, true)
    }
    callback(new Error(`Origem não permitida: ${origin}`))
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  credentials: true,
}))
app.use(express.json({ limit: '1mb' }))

// Rate limiting: 60 req/min por IP (proteção básica)
app.use(rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas requisições. Tente novamente em 1 minuto.' },
}))

// Rate limiting mais restrito para a rota de punch (20 batidas/min por IP)
const punchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  message: { error: 'Limite de batidas atingido. Tente novamente em 1 minuto.' },
})

// ----------------------------------------------------------------
// Rotas
// ----------------------------------------------------------------

const health = (_req: express.Request, res: express.Response) =>
  res.json({ status: missingConfig.length ? 'misconfigured' : 'ok', missing: missingConfig, ts: new Date().toISOString() })
app.get('/health', health)
app.get('/api/health', health)

app.use('/api', (_req, res, next) => {
  if (!missingConfig.length) return next()
  res.status(503).json({ error: `Servidor sem configuração: ${missingConfig.join(', ')}` })
})

app.use('/api/platform',     platformRouter)
app.use('/api/company',      companyRouter)
app.use('/api/schedules',    schedulesRouter)
app.use('/api/time-records', timeRecordsRouter)
app.use('/api/time-records/punch', punchLimiter)
app.use('/api/locations',    locationsRouter)
app.use('/api/employees',    employeesRouter)
app.use('/api/reports',      reportsRouter)
app.use('/api/reports',      pdfRouter)

// 404
app.use((_req, res) => res.status(404).json({ error: 'Rota não encontrada' }))

// Error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err)
  res.status(500).json({ error: 'Erro interno do servidor' })
})

// ----------------------------------------------------------------
// Start
// ----------------------------------------------------------------

// Na Vercel quem atende é a função; o listen é só para rodar localmente
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`🚀 Servidor rodando na porta ${PORT}`)
    console.log(`   ENV: ${process.env.NODE_ENV ?? 'development'}`)
  })
}

export default app
