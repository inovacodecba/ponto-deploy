'use client'

import { useEffect, useState } from 'react'
import AppShell from '@/components/layout/AppShell'
import { supabase } from '@/lib/supabase'
import type { TimeAdjustment } from '@/types'

type Filter = 'pending' | 'approved' | 'rejected'

export default function AdjustmentsPage() {
  const [adjustments, setAdjustments] = useState<TimeAdjustment[]>([])
  const [loading,     setLoading]     = useState(true)
  const [filter,      setFilter]      = useState<Filter>('pending')
  const [reviewing,   setReviewing]   = useState<string | null>(null)

  useEffect(() => { load() }, [filter])

  async function load() {
    setLoading(true)
    const { data } = await supabase
      .from('time_adjustments')
      .select('*, employees(name, department)')
      .eq('status', filter)
      .order('created_at', { ascending: false })
      .limit(50)
    setAdjustments((data ?? []) as TimeAdjustment[])
    setLoading(false)
  }

  async function review(id: string, decision: 'approved' | 'rejected', note: string) {
    setReviewing(id)
    await supabase
      .from('time_adjustments')
      .update({ status: decision, review_note: note || null, reviewed_at: new Date().toISOString() })
      .eq('id', id)
    setReviewing(null)
    load()
  }

  const counts = { pending: 0, approved: 0, rejected: 0 }
  // (seria carregado em paralelo num app real)

  const FILTER_LABELS: Record<Filter, string> = { pending: 'Pendentes', approved: 'Aprovados', rejected: 'Recusados' }
  const TYPE_LABELS = { correction: 'Correção', addition: 'Nova batida', removal: 'Remoção' }

  return (
    <AppShell>
      <div className="p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Ajustes de Ponto</h1>
          <p className="text-sm text-gray-500 mt-1">Solicitações de ajuste enviadas pelos funcionários</p>
        </div>

        {/* Filter tabs */}
        <div className="flex gap-2 mb-6">
          {(['pending', 'approved', 'rejected'] as Filter[]).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                filter === f
                  ? f === 'pending' ? 'bg-yellow-100 text-yellow-800'
                  : f === 'approved' ? 'bg-green-100 text-green-800'
                  : 'bg-red-100 text-red-800'
                  : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {FILTER_LABELS[f]}
            </button>
          ))}
        </div>

        {/* List */}
        <div className="space-y-3">
          {loading && <div className="text-center py-16 text-gray-400">Carregando...</div>}

          {!loading && adjustments.length === 0 && (
            <div className="text-center py-16 bg-white rounded-xl border border-gray-100">
              <p className="text-3xl mb-3">✅</p>
              <p className="text-gray-500">Nenhum ajuste {FILTER_LABELS[filter].toLowerCase()}</p>
            </div>
          )}

          {adjustments.map(adj => (
            <AdjustmentCard
              key={adj.id}
              adjustment={adj}
              reviewing={reviewing === adj.id}
              onReview={(decision, note) => review(adj.id, decision, note)}
              typLabel={TYPE_LABELS[adj.adjustment_type]}
            />
          ))}
        </div>
      </div>
    </AppShell>
  )
}

function AdjustmentCard({ adjustment: adj, reviewing, onReview, typLabel }: {
  adjustment: TimeAdjustment
  reviewing: boolean
  onReview: (d: 'approved' | 'rejected', note: string) => void
  typLabel: string
}) {
  const [note, setNote] = useState('')

  const reqTime  = new Date(adj.requested_time).toLocaleString('pt-BR')
  const origTime = adj.original_time ? new Date(adj.original_time).toLocaleString('pt-BR') : null

  const STATUS_STYLE: Record<string, string> = {
    pending:  'bg-yellow-50 text-yellow-700',
    approved: 'bg-green-50 text-green-700',
    rejected: 'bg-red-50 text-red-700',
  }
  const STATUS_LABEL: Record<string, string> = { pending: 'Pendente', approved: 'Aprovado', rejected: 'Recusado' }

  return (
    <div className="bg-white rounded-xl border border-gray-100 p-5">
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 font-bold text-sm flex items-center justify-center flex-shrink-0">
            {(adj.employees as any)?.name?.charAt(0) ?? '?'}
          </div>
          <div>
            <p className="font-semibold text-gray-900 text-sm">{(adj.employees as any)?.name}</p>
            <p className="text-xs text-gray-400">{(adj.employees as any)?.department ?? '—'}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{typLabel}</span>
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${STATUS_STYLE[adj.status]}`}>
            {STATUS_LABEL[adj.status]}
          </span>
        </div>
      </div>

      <div className="bg-gray-50 rounded-lg p-3 mb-3 text-sm space-y-1.5">
        {origTime && <p><span className="text-gray-400">Original:</span> <span className="font-medium">{origTime}</span></p>}
        <p><span className="text-gray-400">Solicitado:</span> <span className="font-semibold text-brand-700">{reqTime}</span></p>
        <p><span className="text-gray-400">Motivo:</span> <span className="text-gray-700">{adj.reason}</span></p>
        {adj.review_note && <p><span className="text-gray-400">Nota do revisor:</span> <span className="text-gray-700">{adj.review_note}</span></p>}
      </div>

      {adj.status === 'pending' && (
        <div className="space-y-2">
          <input
            value={note} onChange={e => setNote(e.target.value)}
            placeholder="Nota (opcional)..."
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          <div className="flex gap-2">
            <button
              onClick={() => onReview('approved', note)}
              disabled={reviewing}
              className="flex-1 bg-green-600 hover:bg-green-700 text-white text-sm font-semibold py-2 rounded-lg disabled:opacity-50 transition"
            >
              {reviewing ? '...' : '✓ Aprovar'}
            </button>
            <button
              onClick={() => onReview('rejected', note)}
              disabled={reviewing}
              className="flex-1 border border-red-200 text-red-600 hover:bg-red-50 text-sm font-semibold py-2 rounded-lg disabled:opacity-50 transition"
            >
              ✕ Recusar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
