// Ponto de entrada (Vercel e local). Carrega o app protegido: se algo quebrar ao iniciar,
// responde com a mensagem do erro em vez de derrubar a função sem explicação.
import type { IncomingMessage, ServerResponse } from 'http'

type Handler = (req: IncomingMessage, res: ServerResponse) => void

let app: Handler | undefined
let startupError: Error | undefined

try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  app = require('./app').default
} catch (err) {
  startupError = err as Error
  console.error('Falha ao iniciar o servidor:', err)
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (app) return app(req, res)
  res.statusCode = 500
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify({ error: 'Falha ao iniciar o servidor', detail: startupError?.message ?? 'desconhecido' }))
}
