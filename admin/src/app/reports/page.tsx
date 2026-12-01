'use client'

import { useEffect, useState } from 'react'
import AppShell from '@/components/layout/AppShell'
import { apiFetch, apiDownloadBlob } from '@/lib/api'
import { supabase } from '@/lib/supabase'
import type { Employee } from '@/types'

interface OvertimeEmployee {
  employee_id: string
  name: string
  department?: string
  total_worked_hours: number
  expected_hours: number
  overtime_hours: number
}

interface Mirror {
  employee: { id: string; name: string; cpf?: string; position?: string; department?: string }
  period: { month: string }
  summary: { days_worked: number; total_worked_hours: number; expected_hours: number; balance_label: string }
  days: Record<string, { records: any[]; worked_minutes: number | null }>
  adjustments: any[]
}

export default function ReportsPage() {
  const [month,     setMonth]     = useState(new Date().toISOString().slice(0, 7))
  const [employees, setEmployees] = useState<Employee[]>([])
  const [empId,     setEmpId]     = useState('')
  const [mirror,    setMirror]    = useState<Mirror | null>(null)
  const [overtime,  setOvertime]  = useState<OvertimeEmployee[]>([])
  const [tab,       setTab]       = useState<'mirror' | 'overtime'>('overtime')
  const [loading,   setLoading]   = useState(false)
  const [pdfLoading, setPdfLoading] = useState(false)

  useEffect(() => {
    supabase.from('employees').select('id, name, department').eq('is_active', true).order('name')
      .then(({ data }) => { setEmployees((data ?? []) as Employee[]); if (data?.[0]) setEmpId(data[0].id) })
  }, [])

  useEffect(() => { if (tab === 'overtime') loadOvertime() }, [month, tab])
  useEffect(() => { if (tab === 'mirror' && empId) loadMirror() }, [month, empId, tab])

  async function loadOvertime() {
    setLoading(true)
    try {
      const data = await apiFetch<{ employees: OvertimeEmployee[] }>(`/api/reports/overtime?month=${month}`)
      setOvertime(data.employees)
    } catch { setOvertime([]) }
    setLoading(false)
  }

  async function loadMirror() {
    if (!empId) return
    setLoading(true)
    try {
      const data = await apiFetch<Mirror>(`/api/reports/mirror?employee_id=${empId}&month=${month}`)
      setMirror(data)
    } catch { setMirror(null) }
    setLoading(false)
  }

  function changeMonth(dir: 1 | -1) {
    const [y, m] = month.split('-').map(Number)
    const d = new Date(y, m - 1 + dir, 1)
    setMonth(d.toISOString().slice(0, 7))
  }

  const monthLabel = new Date(month + '-02').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

  return (
    <AppShell>
      <div className="p-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Relatórios</h1>

          {/* Month navigator */}
          <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg px-3 py-2">
            <button onClick={() => changeMonth(-1)} className="text-gray-400 hover:text-gray-700">‹</button>
            <span className="text-sm font-medium capitalize px-2">{monthLabel}</span>
            <button onClick={() => changeMonth(1)} className="text-gray-400 hover:text-gray-700">›</button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6">
          {([['overtime', 'Horas Extras'], ['mirror', 'Espelho de Ponto']] as const).map(([t, label]) => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${tab === t ? 'bg-brand-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* OVERTIME tab */}
        {tab === 'overtime' && (
          <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  <th className="text-left px-5 py-3 font-medium text-gray-500">Funcionário</th>
                  <th className="text-right px-5 py-3 font-medium text-gray-500">Trabalhadas</th>
                  <th className="text-right px-5 py-3 font-medium text-gray-500">Previstas</th>
                  <th className="text-right px-5 py-3 font-medium text-gray-500">Horas extras</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {loading && <tr><td colSpan={4} className="text-center py-10 text-gray-400">Carregando...</td></tr>}
                {!loading && overtime.length === 0 && <tr><td colSpan={4} className="text-center py-10 text-gray-400">Nenhum dado neste mês</td></tr>}
                {overtime.map(emp => (
                  <tr key={emp.employee_id} className="hover:bg-gray-50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-gray-900">{emp.name}</p>
                      <p className="text-xs text-gray-400">{emp.department ?? '—'}</p>
                    </td>
                    <td className="px-5 py-3 text-right font-medium">{emp.total_worked_hours}h</td>
                    <td className="px-5 py-3 text-right text-gray-500">{emp.expected_hours}h</td>
                    <td className="px-5 py-3 text-right">
                      <span className={`font-bold ${emp.overtime_hours > 0 ? 'text-orange-600' : 'text-gray-400'}`}>
                        {emp.overtime_hours > 0 ? `+${emp.overtime_hours}h` : '—'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* MIRROR tab */}
        {tab === 'mirror' && (
          <div className="space-y-4">
            {/* Employee selector */}
            <div className="flex gap-3 items-center">
              <select
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm flex-1 max-w-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
                value={empId} onChange={e => setEmpId(e.target.value)}
              >
                {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
              <button
                disabled={!empId || pdfLoading}
                onClick={async () => {
                  if (!empId) return
                  setPdfLoading(true)
                  try {
                    const { blob, filename } = await apiDownloadBlob(
                      `/api/reports/mirror/pdf?employee_id=${empId}&month=${month}`
                    )
                    const url = URL.createObjectURL(blob)
                    const a   = document.createElement('a')
                    a.href     = url
                    a.download = filename
                    document.body.appendChild(a)
                    a.click()
                    document.body.removeChild(a)
                    URL.revokeObjectURL(url)
                  } catch (err) {
                    alert('Erro ao gerar PDF: ' + (err as Error).message)
                  } finally {
                    setPdfLoading(false)
                  }
                }}
                className="border border-gray-200 hover:bg-gray-50 text-sm px-4 py-2 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {pdfLoading ? 'Gerando...' : '📄 Exportar PDF'}
              </button>
            </div>

            {loading && <div className="text-center py-16 text-gray-400">Carregando...</div>}

            {mirror && !loading && (
              <>
                {/* Summary */}
                <div className="grid grid-cols-4 gap-3">
                  {[
                    { label: 'Dias trabalhados', value: mirror.summary.days_worked },
                    { label: 'Horas trabalhadas', value: `${mirror.summary.total_worked_hours}h` },
                    { label: 'Horas previstas', value: `${mirror.summary.expected_hours}h` },
                    { label: 'Saldo', value: mirror.summary.balance_label, highlight: true },
                  ].map(s => (
                    <div key={s.label} className="bg-white rounded-xl border border-gray-100 p-4">
                      <p className="text-xs text-gray-400 mb-1">{s.label}</p>
                      <p className={`text-2xl font-extrabold ${s.highlight ? (mirror.summary.balance_label.startsWith('+') ? 'text-green-600' : 'text-red-600') : 'text-gray-900'}`}>
                        {s.value}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Days table */}
                <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-100">
                        <th className="text-left px-5 py-3 font-medium text-gray-500">Data</th>
                        <th className="text-left px-5 py-3 font-medium text-gray-500">Batidas</th>
                        <th className="text-right px-5 py-3 font-medium text-gray-500">Horas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {Object.entries(mirror.days)
                        .sort(([a], [b]) => a.localeCompare(b))
                        .map(([date, day]) => {
                          const d = new Date(date + 'T12:00:00')
                          const dateLabel = d.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })
                          return (
                            <tr key={date} className="hover:bg-gray-50">
                              <td className="px-5 py-3 font-medium capitalize">{dateLabel}</td>
                              <td className="px-5 py-3 text-gray-500">
                                {day.records.map((r: any) =>
                                  new Date(r.recorded_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
                                ).join(' · ')}
                              </td>
                              <td className="px-5 py-3 text-right font-medium">
                                {day.worked_minutes ? `${(day.worked_minutes / 60).toFixed(1)}h` : '—'}
                              </td>
                            </tr>
                          )
                        })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </AppShell>
  )
}
