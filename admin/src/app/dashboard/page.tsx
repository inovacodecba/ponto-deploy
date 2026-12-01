'use client'

import { useEffect, useState } from 'react'
import AppShell from '@/components/layout/AppShell'
import { apiFetch } from '@/lib/api'
import { supabase } from '@/lib/supabase'
import { clsx } from 'clsx'
import type { TimeRecord } from '@/types'

interface LiveRecord extends TimeRecord {
  employees: { name: string; department?: string }
}

const PUNCH_LABELS: Record<string, { label: string; color: string }> = {
  entry:       { label: 'Entrada',          color: 'text-green-600' },
  exit:        { label: 'Saída',            color: 'text-red-600'   },
  break_start: { label: 'Início Intervalo', color: 'text-yellow-600'},
  break_end:   { label: 'Fim Intervalo',    color: 'text-blue-600'  },
  auto:        { label: 'Ponto',            color: 'text-gray-500'  },
}

export default function DashboardPage() {
  const [records,  setRecords]  = useState<LiveRecord[]>([])
  const [loading,  setLoading]  = useState(true)
  const [lastUpdate, setLastUpdate] = useState(new Date())

  async function load() {
    try {
      // Busca batidas de hoje de todos os funcionários
      const today = new Date(); today.setHours(0,0,0,0)
      const { data } = await supabase
        .from('time_records')
        .select('*, employees(name, department), locations(name)')
        .gte('recorded_at', today.toISOString())
        .order('recorded_at', { ascending: false })
        .limit(100)

      setRecords((data ?? []) as LiveRecord[])
      setLastUpdate(new Date())
    } catch {}
    setLoading(false)
  }

  useEffect(() => {
    load()
    // Atualiza a cada 30s
    const timer = setInterval(load, 30_000)
    return () => clearInterval(timer)
  }, [])

  // Calcula estatísticas
  const present = new Set(records.filter(r => r.punch_type !== 'exit').map(r => r.employee_id)).size
  const suspicious = records.filter(r => r.status === 'suspicious').length

  const stats = [
    { label: 'Presentes hoje',   value: present,         color: 'bg-green-50  text-green-700',  icon: '✅' },
    { label: 'Batidas suspeitas', value: suspicious,     color: 'bg-yellow-50 text-yellow-700', icon: '⚠️' },
    { label: 'Total de batidas',  value: records.length, color: 'bg-blue-50   text-blue-700',   icon: '🕐' },
  ]

  return (
    <AppShell>
      <div className="p-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-sm text-gray-500 mt-1">
              {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-gray-400">
              Atualizado às {lastUpdate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
            </span>
            <button
              onClick={load}
              className="text-sm bg-white border border-gray-200 hover:bg-gray-50 px-3 py-1.5 rounded-lg transition"
            >
              🔄 Atualizar
            </button>
          </div>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          {stats.map(s => (
            <div key={s.label} className="bg-white rounded-xl border border-gray-100 p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-gray-500">{s.label}</span>
                <span className="text-xl">{s.icon}</span>
              </div>
              <div className={clsx('text-3xl font-extrabold rounded-lg px-2 py-0.5 inline-block', s.color)}>
                {loading ? '—' : s.value}
              </div>
            </div>
          ))}
        </div>

        {/* Feed ao vivo */}
        <div className="bg-white rounded-xl border border-gray-100">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Feed ao vivo — batidas de hoje</h2>
            <span className="flex items-center gap-1.5 text-xs text-green-600 font-medium">
              <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              Ao vivo
            </span>
          </div>

          {loading ? (
            <div className="py-12 text-center text-gray-400">Carregando...</div>
          ) : records.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-gray-400">Nenhuma batida registrada hoje</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {records.map(rec => {
                const info = PUNCH_LABELS[rec.punch_type] ?? PUNCH_LABELS.auto
                const time = new Date(rec.recorded_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
                return (
                  <div key={rec.id} className="flex items-center gap-4 px-6 py-3 hover:bg-gray-50 transition">
                    <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center text-sm font-bold text-gray-500 flex-shrink-0">
                      {rec.employees?.name?.charAt(0) ?? '?'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">{rec.employees?.name}</p>
                      <p className="text-xs text-gray-400">{rec.employees?.department ?? '—'}</p>
                    </div>
                    <div className="text-right">
                      <p className={clsx('text-sm font-semibold', info.color)}>{info.label}</p>
                      <p className="text-xs text-gray-400">{(rec as any).locations?.name ?? '—'}</p>
                    </div>
                    <div className="text-right w-14">
                      <p className="text-sm font-bold text-gray-900">{time}</p>
                      {rec.status === 'suspicious' && (
                        <span className="text-xs text-yellow-600">⚠ suspeito</span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  )
}
