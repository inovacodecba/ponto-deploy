import type { Tone } from '@/components/ui'

export type JustificationKind = 'late' | 'absence' | 'early_leave' | 'other'
export type JustificationStatus = 'pending' | 'accepted' | 'rejected'

export interface Justification {
  id: string
  company_id: string
  employee_id: string
  date: string
  kind: JustificationKind
  reason: string
  attachment_path: string | null
  status: JustificationStatus
  review_note: string | null
  reviewed_at: string | null
  created_at: string
  employees?: { name: string; department?: string | null } | null
}

export const KIND_LABEL: Record<JustificationKind, string> = {
  late: 'Atraso',
  absence: 'Falta',
  early_leave: 'Saída antecipada',
  other: 'Outro',
}

export const JUST_STATUS: Record<JustificationStatus, { label: string; tone: Tone }> = {
  pending:  { label: 'Em análise', tone: 'warning' },
  accepted: { label: 'Aceita',     tone: 'success' },
  rejected: { label: 'Recusada',   tone: 'danger' },
}

export const formatDay = (date: string) =>
  new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })

export const JUSTIFICATIONS_BUCKET = 'justificativas'
