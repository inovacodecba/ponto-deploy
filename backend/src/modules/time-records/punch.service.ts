import { supabase } from '../../config/supabase'
import { validateQrToken } from '../locations/qr.service'
import { isInsideGeofence } from '../../shared/utils/geo'
import type { PunchRequest, Location, Employee } from '../../shared/types'

export interface PunchResult {
  success: boolean
  recordId?: string
  recordedAt?: string
  locationName?: string
  protocol?: string
  status: 'valid' | 'suspicious' | 'rejected'
  message: string
}

export async function processPunch(
  employee: Employee,
  req: PunchRequest,
  clientIp: string
): Promise<PunchResult> {

  // 1. Busca o local pelo ID (vem no QR)
  const { data: location, error: locErr } = await supabase
    .from('locations')
    .select('*')
    .eq('id', req.locationId)
    .eq('company_id', employee.company_id)
    .eq('is_active', true)
    .single()

  if (locErr || !location) {
    return { success: false, status: 'rejected', message: 'Este QR Code não é de um local da sua empresa, ou o local foi desativado.' }
  }

  const loc = location as Location

  // 2. Valida o token do QR Code
  const qrValidation = validateQrToken(req.qrToken, loc)
  if (!qrValidation.valid) {
    return { success: false, status: 'rejected', message: qrValidation.reason! }
  }

  // 3. Checagem de GPS mockado (detectado pelo app via Play Integrity)
  if (req.gps?.isMocked) {
    // Registra como suspeito mas não rejeita (pode ser política da empresa)
    await insertAuditLog(employee, 'fake_gps_detected', req)
  }

  // 4. Validação de geocerca (server-side — não confia no GPS do app sozinho)
  let geofencePassed: boolean | undefined
  let distanceMeters: number | undefined

  // Local com coordenadas exige a localização do celular (sem ela, daria para bater ponto de qualquer lugar)
  if (!req.gps && loc.latitude && loc.longitude) {
    return {
      success: false,
      status: 'rejected',
      message: 'Ative a localização do celular e permita o acesso para bater ponto.',
    }
  }

  if (req.gps && loc.latitude && loc.longitude) {
    const geo = isInsideGeofence(
      req.gps.latitude,
      req.gps.longitude,
      loc.latitude,
      loc.longitude,
      loc.geofence_radius
    )
    geofencePassed = geo.passed
    distanceMeters = geo.distanceMeters

    if (!geofencePassed) {
      return {
        success: false,
        status: 'rejected',
        message: `Você está fora do local permitido (${Math.round(distanceMeters)}m de distância, limite: ${loc.geofence_radius}m)`,
      }
    }
  }

  // 5. Detecta tipo de batida (auto: alterna entry/exit)
  const punchType = await detectPunchType(employee.id)

  // 6. Atualiza/registra device fingerprint
  await upsertDevice(employee.id, req)

  // 7. Insere o registro — hora é do servidor (default now())
  const { data: record, error: recErr } = await supabase
    .from('time_records')
    .insert({
      employee_id:      employee.id,
      company_id:       employee.company_id,
      location_id:      loc.id,
      punch_type:       punchType,
      client_ip:        clientIp,
      device_id:        req.deviceId,
      device_os:        req.deviceOs,
      app_version:      req.appVersion,
      gps_latitude:     req.gps?.latitude,
      gps_longitude:    req.gps?.longitude,
      gps_accuracy:     req.gps?.accuracy,
      gps_is_mocked:    req.gps?.isMocked ?? false,
      geofence_passed:  geofencePassed,
      distance_meters:  distanceMeters,
      status:           req.gps?.isMocked ? 'suspicious' : 'valid',
      rejection_reason: null,
    })
    .select('id, recorded_at, record_hash')
    .single()

  if (recErr || !record) {
    console.error('Erro ao inserir registro:', recErr)
    return { success: false, status: 'rejected', message: 'Erro interno ao registrar ponto' }
  }

  return {
    success: true,
    recordId:     record.id,
    recordedAt:   record.recorded_at,
    locationName: loc.name,
    protocol:     record.record_hash.substring(0, 8).toUpperCase(),
    status:       req.gps?.isMocked ? 'suspicious' : 'valid',
    message:      `Ponto registrado com sucesso — ${loc.name}`,
  }
}

// ----------------------------------------------------------------
// Detecta se a próxima batida deve ser entrada ou saída
// ----------------------------------------------------------------
async function detectPunchType(
  employeeId: string
): Promise<'entry' | 'exit' | 'break_start' | 'break_end'> {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const { data } = await supabase
    .from('time_records')
    .select('punch_type')
    .eq('employee_id', employeeId)
    .gte('recorded_at', today.toISOString())
    .order('recorded_at', { ascending: false })
    .limit(1)

  const last = data?.[0]?.punch_type

  // Lógica simples de alternância
  if (!last || last === 'exit')           return 'entry'
  if (last === 'entry')                   return 'exit'
  if (last === 'break_start')             return 'break_end'
  return 'exit'
}

// ----------------------------------------------------------------
// Upsert do device fingerprint
// ----------------------------------------------------------------
async function upsertDevice(employeeId: string, req: PunchRequest) {
  await supabase
    .from('employee_devices')
    .upsert(
      {
        employee_id:   employeeId,
        device_id:     req.deviceId,
        device_os:     req.deviceOs,
        last_seen_at:  new Date().toISOString(),
      },
      { onConflict: 'employee_id,device_id', ignoreDuplicates: false }
    )
}

// ----------------------------------------------------------------
// Log de auditoria
// ----------------------------------------------------------------
async function insertAuditLog(
  employee: Employee,
  action: string,
  req: PunchRequest
) {
  await supabase.from('audit_logs').insert({
    company_id: employee.company_id,
    actor_id:   employee.id,
    action,
    entity:     'time_records',
    metadata:   { deviceId: req.deviceId, locationId: req.locationId },
  })
}
