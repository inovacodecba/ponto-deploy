import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import QRCode from 'qrcode'
import { Location } from '../../shared/types'

// Segredo do QR dinâmico: QR_SECRET se existir; senão derivado da chave de serviço (nunca um valor fixo no código)
const QR_SECRET = process.env.QR_SECRET
  || crypto.createHash('sha256').update('ponto-code-qr:' + (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '')).digest('hex')
// Folga para quem escaneou no último segundo antes do código trocar
const QR_GRACE_SECONDS = 90

// ----------------------------------------------------------------
// Gera o token que vai dentro do QR Code
// ----------------------------------------------------------------

export function generateQrToken(location: Location): string {
  if (location.qr_type === 'dynamic') {
    // JWT com expiração — expira em qr_ttl_minutes minutos
    return jwt.sign(
      { locationId: location.id, companyId: location.company_id, type: 'dynamic' },
      QR_SECRET,
      { expiresIn: location.qr_ttl_minutes * 60 + QR_GRACE_SECONDS }
    )
  }

  // QR estático: HMAC-SHA256(locationId + secret) — não expira
  return crypto
    .createHmac('sha256', location.qr_secret)
    .update(location.id)
    .digest('hex')
}

// ----------------------------------------------------------------
// Valida o token recebido do app
// ----------------------------------------------------------------

export interface QrValidationResult {
  valid: boolean
  locationId?: string
  companyId?: string
  reason?: string
}

export function validateQrToken(
  token: string,
  location: Location
): QrValidationResult {
  if (location.qr_type === 'dynamic') {
    try {
      const decoded = jwt.verify(token, QR_SECRET) as {
        locationId: string
        companyId: string
      }

      if (decoded.locationId !== location.id) {
        return { valid: false, reason: 'QR Code não pertence a este local' }
      }

      return { valid: true, locationId: decoded.locationId, companyId: decoded.companyId }
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) {
        return { valid: false, reason: 'QR Code expirado — solicite um novo' }
      }
      return { valid: false, reason: 'QR Code inválido' }
    }
  }

  // QR estático: recalcula o HMAC e compara
  const expected = crypto
    .createHmac('sha256', location.qr_secret)
    .update(location.id)
    .digest('hex')

  if (token !== expected) {
    return { valid: false, reason: 'QR Code inválido' }
  }

  return { valid: true, locationId: location.id, companyId: location.company_id }
}

// ----------------------------------------------------------------
// Gera a imagem PNG do QR Code (base64 ou Buffer)
// ----------------------------------------------------------------

export interface QrImageOptions {
  format: 'base64' | 'buffer'
  width?: number       // px, padrão 400
  margin?: number      // padrão 2
  darkColor?: string   // padrão '#000000'
  lightColor?: string  // padrão '#ffffff'
}

export async function generateQrImage(
  location: Location,
  options: QrImageOptions = { format: 'base64', width: 400 }
): Promise<string | Buffer> {
  const token = generateQrToken(location)

  // A URL que o app vai ler ao escanear
  const qrContent = JSON.stringify({
    locationId: location.id,
    companyId: location.company_id,
    token,
    type: location.qr_type,
  })

  const opts = {
    width: options.width ?? 400,
    margin: options.margin ?? 2,
    color: {
      dark: options.darkColor ?? '#000000',
      light: options.lightColor ?? '#ffffff',
    },
  }

  if (options.format === 'base64') {
    return QRCode.toDataURL(qrContent, opts)  // data:image/png;base64,...
  }

  return QRCode.toBuffer(qrContent, opts)
}

// ----------------------------------------------------------------
// Para QR dinâmico: retorna o tempo restante em segundos
// ----------------------------------------------------------------

export function getQrRemainingSeconds(token: string): number | null {
  try {
    const decoded = jwt.decode(token) as { exp?: number } | null
    if (!decoded?.exp) return null
    return Math.max(0, decoded.exp - Math.floor(Date.now() / 1000))
  } catch {
    return null
  }
}
