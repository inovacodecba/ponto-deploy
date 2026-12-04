export interface Employee {
  id: string
  company_id: string
  name: string
  cpf?: string
  role: 'employee' | 'manager' | 'admin'
  department?: string
  position?: string
  is_active: boolean
  /** false = não bate ponto e fica fora do banco de horas (ex.: administradores) */
  tracks_time: boolean
}

export interface Location {
  id: string
  company_id: string
  name: string
  latitude?: number
  longitude?: number
  geofence_radius: number  // metros
  qr_type: 'static' | 'dynamic'
  qr_ttl_minutes: number
  qr_secret: string
  is_active: boolean
}

export interface TimeRecord {
  id: string
  employee_id: string
  company_id: string
  location_id?: string
  recorded_at: string        // sempre do servidor
  punch_type: 'entry' | 'break_start' | 'break_end' | 'exit' | 'auto'
  client_ip?: string
  device_id?: string
  gps_latitude?: number
  gps_longitude?: number
  gps_accuracy?: number
  gps_is_mocked: boolean
  geofence_passed?: boolean
  distance_meters?: number
  status: 'valid' | 'suspicious' | 'rejected'
  rejection_reason?: string
  record_hash: string
}

// Payload embutido no QR Code
export interface QrPayload {
  locationId: string
  companyId: string
  // Para QR dinâmico: JWT com expiração
  // Para QR estático: HMAC do locationId com qr_secret
  token: string
  type: 'static' | 'dynamic'
}

// Body enviado pelo app ao bater ponto
export interface PunchRequest {
  qrToken: string            // token extraído do QR escaneado
  locationId: string
  deviceId: string
  deviceOs: 'ios' | 'android'
  appVersion: string
  gps?: {
    latitude: number
    longitude: number
    accuracy: number
    isMocked?: boolean       // detectado pelo Play Integrity no app
  }
}
