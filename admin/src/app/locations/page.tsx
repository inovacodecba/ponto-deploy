'use client'

import { useEffect, useState, useRef } from 'react'
import AppShell from '@/components/layout/AppShell'
import { apiFetch } from '@/lib/api'
import type { Location } from '@/types'

export default function LocationsPage() {
  const [locations, setLocations] = useState<Location[]>([])
  const [loading,   setLoading]   = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [qrModal,   setQrModal]   = useState<Location | null>(null)

  useEffect(() => { load() }, [])

  async function load() {
    try {
      const data = await apiFetch<{ locations: Location[] }>('/api/locations')
      setLocations(data.locations)
    } catch {}
    setLoading(false)
  }

  async function handleDeactivate(id: string) {
    if (!confirm('Desativar este local? O QR Code ficará inválido.')) return
    try {
      await apiFetch(`/api/locations/${id}/deactivate`, { method: 'PATCH' })
      load()
    } catch (err: any) { alert(err.message) }
  }

  return (
    <AppShell>
      <div className="p-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Locais & QR Codes</h1>
            <p className="text-sm text-gray-500 mt-1">{locations.filter(l => l.is_active).length} locais ativos</p>
          </div>
          <button onClick={() => setShowModal(true)} className="bg-brand-600 hover:bg-brand-700 text-white font-semibold px-4 py-2 rounded-lg text-sm transition">
            + Novo local
          </button>
        </div>

        {loading ? (
          <div className="text-center py-16 text-gray-400">Carregando...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {locations.map(loc => (
              <div key={loc.id} className={`bg-white rounded-xl border p-5 ${loc.is_active ? 'border-gray-100' : 'border-gray-100 opacity-60'}`}>
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900">{loc.name}</h3>
                    {loc.address && <p className="text-xs text-gray-400 mt-0.5">{loc.address}</p>}
                  </div>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${loc.is_active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {loc.is_active ? 'Ativo' : 'Inativo'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 mb-4">
                  <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full font-medium">
                    {loc.qr_type === 'dynamic' ? `🔄 Dinâmico (${loc.qr_ttl_minutes}min)` : '📌 Estático'}
                  </span>
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                    📍 {loc.geofence_radius}m
                  </span>
                  {loc.latitude && (
                    <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">🗺 GPS</span>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => setQrModal(loc)}
                    disabled={!loc.is_active}
                    className="flex-1 text-sm bg-brand-600 hover:bg-brand-700 disabled:opacity-40 text-white font-semibold py-2 rounded-lg transition"
                  >
                    Ver QR Code
                  </button>
                  {loc.is_active && (
                    <button
                      onClick={() => handleDeactivate(loc.id)}
                      className="text-sm border border-red-200 text-red-600 hover:bg-red-50 px-3 py-2 rounded-lg transition"
                    >
                      Desativar
                    </button>
                  )}
                </div>
              </div>
            ))}

            {locations.length === 0 && (
              <div className="col-span-3 text-center py-16 text-gray-400">
                <p className="text-4xl mb-3">📍</p>
                <p>Nenhum local cadastrado</p>
                <p className="text-sm mt-1">Crie um local para gerar o primeiro QR Code</p>
              </div>
            )}
          </div>
        )}
      </div>

      {showModal && <NewLocationModal onClose={() => setShowModal(false)} onSaved={() => { setShowModal(false); load() }} />}
      {qrModal   && <QrModal location={qrModal} onClose={() => setQrModal(null)} />}
    </AppShell>
  )
}

function NewLocationModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form,    setForm]    = useState({ name: '', address: '', latitude: '', longitude: '', geofence_radius: 150, qr_type: 'dynamic' as const, qr_ttl_minutes: 5 })
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError('')
    try {
      await apiFetch('/api/locations', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          latitude:  form.latitude  ? Number(form.latitude)  : undefined,
          longitude: form.longitude ? Number(form.longitude) : undefined,
        }),
      })
      onSaved()
    } catch (err: any) { setError(err.message); setLoading(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl max-h-screen overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold">Novo local</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
        </div>
        {error && <div className="bg-red-50 text-red-700 text-sm rounded-lg px-4 py-2 mb-4">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Nome do local *</label>
            <input required className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))} placeholder="Ex: Escritório Centro" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Endereço</label>
            <input className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" value={form.address} onChange={e => setForm(f => ({...f, address: e.target.value}))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Latitude</label>
              <input type="number" step="any" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" value={form.latitude} onChange={e => setForm(f => ({...f, latitude: e.target.value}))} placeholder="-23.5505" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Longitude</label>
              <input type="number" step="any" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" value={form.longitude} onChange={e => setForm(f => ({...f, longitude: e.target.value}))} placeholder="-46.6333" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Raio da geocerca (metros)</label>
            <input type="number" min={10} max={5000} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" value={form.geofence_radius} onChange={e => setForm(f => ({...f, geofence_radius: Number(e.target.value)}))} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Tipo de QR Code</label>
            <select className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" value={form.qr_type} onChange={e => setForm(f => ({...f, qr_type: e.target.value as any}))}>
              <option value="dynamic">Dinâmico (expira e renova)</option>
              <option value="static">Estático (permanente)</option>
            </select>
          </div>
          {form.qr_type === 'dynamic' && (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Expiração do QR (minutos)</label>
              <select className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" value={form.qr_ttl_minutes} onChange={e => setForm(f => ({...f, qr_ttl_minutes: Number(e.target.value)}))}>
                <option value={2}>2 minutos</option>
                <option value={5}>5 minutos</option>
                <option value={10}>10 minutos</option>
                <option value={15}>15 minutos</option>
              </select>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 border border-gray-200 rounded-lg py-2.5 text-sm font-medium hover:bg-gray-50">Cancelar</button>
            <button type="submit" disabled={loading} className="flex-1 bg-brand-600 text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-brand-700 disabled:opacity-50">
              {loading ? 'Criando...' : 'Criar local'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function QrModal({ location, onClose }: { location: Location; onClose: () => void }) {
  const [qrData,   setQrData]   = useState<{ qrImageBase64: string; refreshAt?: string } | null>(null)
  const [loading,  setLoading]  = useState(true)
  const refreshRef = useRef<NodeJS.Timeout>()

  async function fetchQr() {
    try {
      const data = await apiFetch<{ qrImageBase64: string; refreshAt?: string }>(`/api/locations/${location.id}/qr`)
      setQrData(data)
      setLoading(false)

      // Para QR dinâmico: agenda a atualização antes de expirar
      if (data.refreshAt) {
        const msLeft = new Date(data.refreshAt).getTime() - Date.now() - 5000
        if (msLeft > 0) {
          refreshRef.current = setTimeout(() => { setLoading(true); fetchQr() }, msLeft)
        }
      }
    } catch {}
  }

  useEffect(() => {
    fetchQr()
    return () => { if (refreshRef.current) clearTimeout(refreshRef.current) }
  }, [])

  function handlePrint() {
    if (!qrData) return
    const win = window.open('', '_blank')
    if (!win) return

    const doc = win.document
    doc.title = `QR Code — ${location.name}`

    const body = doc.body
    body.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;font-family:sans-serif;margin:0'

    const h2 = doc.createElement('h2')
    h2.style.marginBottom = '8px'
    h2.textContent = location.name   // textContent — nunca innerHTML

    const img = doc.createElement('img')
    img.src = qrData.qrImageBase64
    img.alt = 'QR Code'
    img.style.cssText = 'width:300px;height:300px'

    const p = doc.createElement('p')
    p.style.cssText = 'margin-top:8px;color:#6b7280;font-size:13px'
    p.textContent = 'Escaneie com o app Ponto Code'

    body.appendChild(h2)
    body.appendChild(img)
    body.appendChild(p)

    img.onload = () => win.print()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 shadow-xl w-full max-w-sm text-center">
        <div className="flex items-center justify-between mb-4">
          <div className="text-left">
            <h2 className="font-bold text-gray-900">{location.name}</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              {location.qr_type === 'dynamic' ? `Renova a cada ${location.qr_ttl_minutes} min` : 'QR permanente'}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
        </div>

        <div className="bg-gray-50 rounded-xl p-4 mb-4 min-h-[260px] flex items-center justify-center">
          {loading ? (
            <div className="w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
          ) : qrData ? (
            <img src={qrData.qrImageBase64} alt="QR Code" className="w-56 h-56" />
          ) : (
            <p className="text-gray-400">Erro ao gerar QR</p>
          )}
        </div>

        {location.qr_type === 'dynamic' && (
          <p className="text-xs text-yellow-600 bg-yellow-50 rounded-lg px-3 py-2 mb-4">
            ⚠ QR dinâmico — atualiza automaticamente. Imprima apenas para uso imediato ou use um display.
          </p>
        )}

        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 border border-gray-200 rounded-lg py-2.5 text-sm font-medium hover:bg-gray-50">Fechar</button>
          <button onClick={handlePrint} disabled={!qrData} className="flex-1 bg-brand-600 text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-brand-700 disabled:opacity-50">
            🖨 Imprimir
          </button>
        </div>
      </div>
    </div>
  )
}
