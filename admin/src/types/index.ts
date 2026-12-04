export interface Employee {
  id: string
  name: string
  cpf?: string
  role: 'employee' | 'manager' | 'admin'
  department?: string
  position?: string
  phone?: string
  hire_date?: string
  is_active: boolean
  avatar_url?: string
  company_id: string
  /** Já entrou no app alguma vez (criou a senha). */
  has_access?: boolean
  /** false = não bate ponto e fica fora do banco de horas (ex.: administradores) */
  tracks_time?: boolean
  schedule_id?: string | null
}

export interface Location {
  id: string
  name: string
  address?: string
  latitude?: number
  longitude?: number
  geofence_radius: number
  qr_type: 'static' | 'dynamic'
  qr_ttl_minutes: number
  is_active: boolean
}

export interface TimeRecord {
  id: string
  employee_id: string
  recorded_at: string
  punch_type: 'entry' | 'break_start' | 'break_end' | 'exit' | 'auto'
  status: 'valid' | 'suspicious' | 'rejected'
  client_ip?: string
  gps_is_mocked: boolean
  geofence_passed?: boolean
  distance_meters?: number
  record_hash: string
  locations?: { name: string }
  employees?: { name: string; department?: string }
}

export interface TimeAdjustment {
  id: string
  employee_id: string
  adjustment_type: 'correction' | 'addition' | 'removal'
  original_time?: string
  requested_time: string
  reason: string
  status: 'pending' | 'approved' | 'rejected'
  reviewed_at?: string
  review_note?: string
  employees?: { name: string; department?: string }
}

export interface DashboardSummary {
  present: number
  absent: number
  late: number
  total: number
}
