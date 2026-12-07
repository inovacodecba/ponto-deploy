'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { clsx } from 'clsx'
import { AlertTriangle, Maximize2, Search, Link2, Trash2, Crosshair, MapPin, MapPinOff, Pin, Plus, Printer, QrCode, RefreshCw, RotateCw, Timer } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { geocodeByCep, parseCoords } from '@/lib/geocode'
import { plural } from '@/lib/format'
import { useEnterOnce } from '@/lib/motion'
import type { Location } from '@/types'
import {
  Badge, Button, Card, Chip, ChipRow, Dialog, EmptyState, Field, IconButton, Input, PageHeader, Select, Skeleton,
  useConfirm, useToast,
} from '@/components/ui'

type Filter = 'active' | 'inactive' | 'all'

export default function LocationsPage() {
  const [locations, setLocations] = useState<Location[] | null>(null)
  const [error, setError]         = useState<string | false>(false)
  const [filter, setFilter]       = useState<Filter>('active')
  const [creating, setCreating]   = useState(false)
  const [qrFor, setQrFor]         = useState<Location | null>(null)
  const confirm = useConfirm()
  const toast   = useToast()
  const enter   = useEnterOnce()

  const load = useCallback(async () => {
    setError(false)
    try {
      const data = await apiFetch<{ locations: Location[] }>('/api/locations')
      setLocations(data.locations)
    } catch (err) {
      setError((err as Error).message || 'erro desconhecido')
    }
  }, [])

  useEffect(() => { load() }, [load])

  const counts = useMemo(() => {
    const list = locations ?? []
    const active = list.filter(l => l.is_active).length
    return { active, inactive: list.length - active, all: list.length }
  }, [locations])

  const visible = (locations ?? []).filter(l => filter === 'all' || (filter === 'active') === l.is_active)

  async function deactivate(loc: Location) {
    const ok = await confirm({
      title: `Desativar "${loc.name}"?`,
      description: 'O QR Code deste local para de funcionar na hora. As batidas já registradas continuam guardadas.',
      confirmLabel: 'Desativar local',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await apiFetch(`/api/locations/${loc.id}/deactivate`, { method: 'PATCH' })
      setLocations(list => list?.map(l => (l.id === loc.id ? { ...l, is_active: false } : l)) ?? list)
      toast({ title: 'Local desativado', description: loc.name })
    } catch (err) {
      toast({ tone: 'error', title: 'Não foi possível desativar', description: (err as Error).message })
    }
  }

  async function remove(loc: Location) {
    const ok = await confirm({
      title: `Excluir "${loc.name}"?`,
      description: 'O local e o QR Code dele somem de vez. Só é possível excluir locais que ainda não têm nenhuma batida registrada.',
      confirmLabel: 'Excluir local',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await apiFetch(`/api/locations/${loc.id}`, { method: 'DELETE' })
      setLocations(list => list?.filter(l => l.id !== loc.id) ?? list)
      toast({ title: 'Local excluído', description: loc.name })
    } catch (err) {
      toast({ tone: 'error', title: 'Não foi possível excluir', description: (err as Error).message })
    }
  }

  return (
    <>
      <PageHeader
        title="Locais"
        subtitle={locations ? `${plural(counts.active, 'local ativo', 'locais ativos')} para bater ponto` : 'Carregando…'}
        actions={
          <Button icon={Plus} onClick={() => setCreating(true)}>
            <span className="sm:hidden">Novo</span>
            <span className="hidden sm:inline">Novo local</span>
          </Button>
        }
      />

      {locations && locations.length > 0 && (
        <div className="mb-4">
          <ChipRow label="Filtrar locais">
            <Chip active={filter === 'active'} count={counts.active} onClick={() => setFilter('active')}>Ativos</Chip>
            <Chip active={filter === 'inactive'} count={counts.inactive} onClick={() => setFilter('inactive')}>Desativados</Chip>
            <Chip active={filter === 'all'} count={counts.all} onClick={() => setFilter('all')}>Todos</Chip>
          </ChipRow>
        </div>
      )}

      {error ? (
        <Card>
          <EmptyState
            tone="danger"
            icon={AlertTriangle}
            title="Não foi possível carregar os locais"
            description={`Detalhe: ${error}`}
            action={<Button variant="secondary" icon={RefreshCw} onClick={load}>Tentar de novo</Button>}
          />
        </Card>
      ) : !locations ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map(i => <Card key={i} className="space-y-3 p-5"><Skeleton className="h-5 w-1/2" /><Skeleton className="h-4 w-3/4" /><Skeleton className="h-11 w-full" /></Card>)}
        </div>
      ) : locations.length === 0 ? (
        <Card>
          <EmptyState
            icon={MapPin}
            title="Nenhum local cadastrado"
            description="Cadastre a sede, uma obra ou um cliente. Cada local gera um QR Code que a equipe escaneia para bater ponto."
            action={<Button icon={Plus} onClick={() => setCreating(true)}>Cadastrar o primeiro local</Button>}
          />
        </Card>
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState icon={MapPinOff} title={filter === 'inactive' ? 'Nenhum local desativado' : 'Nenhum local ativo'} action={<Button variant="secondary" onClick={() => setFilter('all')}>Ver todos</Button>} />
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((loc, i) => (
            <motion.li key={loc.id} {...enter(loc.id, i)}>
              <Card className="flex h-full flex-col p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold text-fg">{loc.name}</h2>
                    <p className="mt-0.5 line-clamp-2 text-sm text-subtle">{loc.address || 'Sem endereço'}</p>
                  </div>
                  {!loc.is_active && <Badge>Desativado</Badge>}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {loc.qr_type === 'dynamic'
                    ? <Badge tone="primary" icon={RotateCw}>Renova a cada {loc.qr_ttl_minutes} min</Badge>
                    : <Badge icon={Pin}>QR fixo</Badge>}
                  <Badge icon={MapPin}>Raio de {loc.geofence_radius} m</Badge>
                  {loc.latitude == null && <Badge tone="warning" icon={AlertTriangle}>Sem coordenadas</Badge>}
                </div>

                <div className="mt-auto flex gap-2 pt-4">
                  {loc.is_active ? (
                    <>
                      <Button variant="secondary" icon={QrCode} className="flex-1" onClick={() => setQrFor(loc)}>Ver QR Code</Button>
                      <IconButton icon={MapPinOff} label={`Desativar ${loc.name}`} variant="danger-ghost" onClick={() => deactivate(loc)} />
                    </>
                  ) : <span className="flex-1" />}
                  <IconButton icon={Trash2} label={`Excluir ${loc.name}`} variant="danger-ghost" onClick={() => remove(loc)} />
                </div>
              </Card>
            </motion.li>
          ))}
        </ul>
      )}

      <NewLocationDialog open={creating} onClose={() => setCreating(false)} onCreated={() => { setFilter('active'); load() }} />
      <QrDialog location={qrFor} onClose={() => setQrFor(null)} onChanged={l => setLocations(list => list?.map(x => (x.id === l.id ? l : x)) ?? list)} />
    </>
  )
}

/* ---------------- Novo local ---------------- */

const emptyForm = { cep: '', number: '', link: '', name: '', address: '', latitude: '', longitude: '', geofence_radius: '150', qr_type: 'static', qr_ttl_minutes: '5' }

function NewLocationDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [form, setForm]       = useState(emptyForm)
  const [errors, setErrors]   = useState<Partial<Record<keyof typeof emptyForm, string>>>({})
  const [loading, setLoading] = useState(false)
  const [locating, setLocating] = useState(false)
  const toast = useToast()

  const [searching, setSearching] = useState(false)
  const [geoNote, setGeoNote] = useState('')

  useEffect(() => { if (open) { setForm(emptyForm); setErrors({}); setGeoNote('') } }, [open])

  async function searchCep() {
    setSearching(true); setGeoNote('')
    try {
      const g = await geocodeByCep(form.cep, form.number)
      setForm(f => ({ ...f, latitude: String(g.latitude), longitude: String(g.longitude), address: f.address || g.address, geofence_radius: g.precision === 'exact' ? f.geofence_radius : String(Math.max(Number(f.geofence_radius) || 0, g.precision === 'street' ? 300 : 500)) }))
      setErrors(e => ({ ...e, latitude: undefined, longitude: undefined }))
      setGeoNote(g.precision === 'exact'
        ? 'Achamos o endereço com o número. Confira no mapa se o marcador está no lugar certo.'
        : g.precision === 'street'
          ? 'Achamos a rua, mas não o número exato. Aumentamos o raio para 300 m. Confira no mapa; se puder, use o link do Google Maps para ficar exato.'
          : 'Achamos só a região do CEP. Aumentamos o raio para 500 m. Recomendamos colar o link do Google Maps para ficar exato.')
    } catch (err) {
      toast({ tone: 'error', title: 'Não foi possível buscar', description: (err as Error).message })
    } finally {
      setSearching(false)
    }
  }

  function applyLink(text: string) {
    setForm(f => ({ ...f, link: text }))
    const c = parseCoords(text)
    if (c) {
      setForm(f => ({ ...f, link: text, latitude: c.latitude.toFixed(6), longitude: c.longitude.toFixed(6) }))
      setErrors(e => ({ ...e, latitude: undefined, longitude: undefined }))
      setGeoNote('Coordenadas preenchidas pelo link. Confira no mapa.')
    } else if (/goo\.gl|maps\.app/.test(text)) {
      setGeoNote('Esse é um link curto. Abra o link, toque e segure no ponto exato do mapa e copie os números que aparecem (ex.: -23.536799, -47.270390).')
    }
  }

  const set = (k: keyof typeof emptyForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm(f => ({ ...f, [k]: e.target.value }))

  function fillMyLocation() {
    if (!navigator.geolocation) {
      toast({ tone: 'error', title: 'Este aparelho não informa a localização' })
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      pos => {
        setForm(f => ({ ...f, latitude: pos.coords.latitude.toFixed(6), longitude: pos.coords.longitude.toFixed(6) }))
        setLocating(false)
        toast({ title: 'Localização preenchida', description: `Precisão de ${Math.round(pos.coords.accuracy)} m` })
      },
      () => {
        setLocating(false)
        toast({ tone: 'error', title: 'Não foi possível obter a localização', description: 'Permita o acesso à localização no navegador.' })
      },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    const lat = form.latitude.trim() ? Number(form.latitude.replace(',', '.')) : undefined
    const lng = form.longitude.trim() ? Number(form.longitude.replace(',', '.')) : undefined
    const radius = Number(form.geofence_radius)
    if (form.name.trim().length < 2) next.name = 'Dê um nome ao local'
    if (lat !== undefined && (Number.isNaN(lat) || lat < -90 || lat > 90)) next.latitude = 'Latitude inválida'
    if (lng !== undefined && (Number.isNaN(lng) || lng < -180 || lng > 180)) next.longitude = 'Longitude inválida'
    if ((lat === undefined) !== (lng === undefined)) next[lat === undefined ? 'latitude' : 'longitude'] = 'Preencha latitude e longitude'
    if (!Number.isFinite(radius) || radius < 10 || radius > 5000) next.geofence_radius = 'Use entre 10 e 5000 metros'
    setErrors(next)
    if (Object.keys(next).length) return

    setLoading(true)
    try {
      await apiFetch('/api/locations', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          address: form.address.trim() || undefined,
          latitude: lat,
          longitude: lng,
          geofence_radius: radius,
          qr_type: form.qr_type,
          qr_ttl_minutes: Number(form.qr_ttl_minutes) || 5,
        }),
      })
      toast({ title: 'Local criado', description: form.name.trim() })
      onCreated()
      onClose()
    } catch (err) {
      toast({ tone: 'error', title: 'Não foi possível criar o local', description: (err as Error).message })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Novo local"
      description="Onde a equipe vai escanear o QR Code para bater ponto."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="new-location" icon={Plus} loading={loading}>Criar local</Button>
        </>
      }
    >
      <form id="new-location" onSubmit={submit} noValidate className="space-y-4">
        <Field label="Nome do local" required error={errors.name}>
          <Input value={form.name} onChange={set('name')} placeholder="Ex.: Sede Centro, Obra Jardim Itália" />
        </Field>
        <Field label="Endereço" hint="Opcional, só para identificar">
          <Input value={form.address} onChange={set('address')} />
        </Field>

        <fieldset className="space-y-3 rounded-sm border p-3">
          <legend className="px-1 text-sm font-medium text-fg">Onde fica</legend>

          <p className="text-sm font-medium text-fg">Pelo CEP</p>
          <div className="grid grid-cols-[1fr_96px] gap-2">
            <Input inputMode="numeric" value={form.cep} onChange={set('cep')} placeholder="CEP" aria-label="CEP" autoComplete="postal-code" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); searchCep() } }} />
            <Input value={form.number} onChange={set('number')} placeholder="Número" aria-label="Número" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); searchCep() } }} />
          </div>
          <Button variant="secondary" icon={Search} block loading={searching} onClick={searchCep}>Buscar endereço</Button>

          <p className="pt-1 text-sm font-medium text-fg">Ou pelo Google Maps <span className="font-normal text-muted">(mais exato)</span></p>
          <div className="relative">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden />
            <Input value={form.link} onChange={e => applyLink(e.target.value)} placeholder="Cole o link ou as coordenadas" aria-label="Link do Google Maps ou coordenadas" className="pl-9" autoComplete="off" />
          </div>
          <p className="text-xs text-subtle">No Google Maps, toque e segure no ponto exato; copie os números que aparecem (ex.: -23.536799, -47.270390) e cole aqui.</p>

          <p className="pt-1 text-sm font-medium text-fg">Ou, se estiver no local agora</p>
          <Button variant="secondary" icon={Crosshair} block loading={locating} onClick={fillMyLocation}>
            Usar minha localização atual
          </Button>

          {geoNote && <p className="rounded-sm bg-primary-soft px-3 py-2 text-xs text-primary-soft-fg" role="status">{geoNote}</p>}

          {form.latitude && form.longitude && !Number.isNaN(Number(form.latitude)) && !Number.isNaN(Number(form.longitude)) && (
            <MapPreview lat={Number(form.latitude)} lng={Number(form.longitude)} />
          )}

          <details className="text-sm">
            <summary className="cursor-pointer select-none py-1 text-muted">Ver ou editar as coordenadas</summary>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <Field label="Latitude" error={errors.latitude}>
                <Input value={form.latitude} onChange={set('latitude')} placeholder="-15.601411" autoComplete="off" />
              </Field>
              <Field label="Longitude" error={errors.longitude}>
                <Input value={form.longitude} onChange={set('longitude')} placeholder="-56.097892" autoComplete="off" />
              </Field>
            </div>
          </details>
          {(errors.latitude || errors.longitude) && <p className="text-xs text-danger">{errors.latitude || errors.longitude}</p>}
          <p className="text-xs text-subtle">Sem a localização, o app não consegue conferir se a pessoa está no local.</p>
        </fieldset>

        <Field label="Raio permitido (metros)" hint="Distância máxima do local em que o ponto é aceito." error={errors.geofence_radius}>
          <Input inputMode="numeric" value={form.geofence_radius} onChange={set('geofence_radius')} />
        </Field>
        <QrTypePicker
          value={form.qr_type as 'static' | 'dynamic'}
          ttl={form.qr_ttl_minutes}
          onChange={v => setForm(f => ({ ...f, qr_type: v }))}
          onTtl={v => setForm(f => ({ ...f, qr_ttl_minutes: v }))}
        />
      </form>
    </Dialog>
  )
}

/* ---------------- Mapa ---------------- */

function MapPreview({ lat, lng }: { lat: number; lng: number }) {
  const d = 0.004
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d},${lat - d},${lng + d},${lat + d}&layer=mapnik&marker=${lat},${lng}`
  return (
    <div className="overflow-hidden rounded-sm border">
      <iframe title="Mapa do local" src={src} className="h-48 w-full" loading="lazy" />
      <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer" className="block border-t bg-surface-2 px-3 py-2 text-center text-xs font-medium text-primary hover:underline">
        Conferir no Google Maps
      </a>
    </div>
  )
}

/* ---------------- Tipo de QR ---------------- */

function QrTypePicker({ value, ttl, onChange, onTtl, disabled }: { value: 'static' | 'dynamic'; ttl: string; onChange: (v: 'static' | 'dynamic') => void; onTtl: (v: string) => void; disabled?: boolean }) {
  const opts = [
    { v: 'static' as const, icon: Printer, title: 'QR fixo', text: 'Imprima e cole no local. Nunca muda.' },
    { v: 'dynamic' as const, icon: RotateCw, title: 'QR que muda', text: 'Fica numa tela (tablet ou monitor) no local e troca sozinho. Foto do código não funciona depois.' },
  ]
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-fg">Tipo de QR Code</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {opts.map(o => (
          <button
            key={o.v}
            type="button"
            disabled={disabled}
            aria-pressed={value === o.v}
            onClick={() => onChange(o.v)}
            className={clsx('flex gap-3 rounded-md border p-3 text-left transition-colors disabled:opacity-60', value === o.v ? 'border-primary bg-primary-soft' : 'bg-surface hover:bg-surface-2')}
          >
            <o.icon className={clsx('mt-0.5 h-5 w-5 shrink-0', value === o.v ? 'text-primary' : 'text-subtle')} aria-hidden />
            <span>
              <span className="block text-sm font-semibold text-fg">{o.title}</span>
              <span className="block text-xs text-muted">{o.text}</span>
            </span>
          </button>
        ))}
      </div>
      {value === 'dynamic' && (
        <label className="mt-3 flex items-center gap-2 text-sm text-fg">
          Trocar o código a cada
          <Select value={ttl} onChange={e => onTtl(e.target.value)} disabled={disabled} className="w-28">
            {['1', '2', '5', '10', '15', '30'].map(m => <option key={m} value={m}>{m} min</option>)}
          </Select>
        </label>
      )}
    </fieldset>
  )
}

/* ---------------- QR Code ---------------- */

function QrDialog({ location, onClose, onChanged }: { location: Location | null; onClose: () => void; onChanged: (l: Location) => void }) {
  const [override, setOverride] = useState<Location | null>(null)
  const [saving, setSaving] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const toast = useToast()
  const [qr, setQr]         = useState<{ qrImageBase64: string; refreshAt?: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const [now, setNow]       = useState(Date.now())
  const refreshTimer = useRef<ReturnType<typeof setTimeout>>()
  const activeId = useRef<string | null>(null)
  const shown = useRef<Location | null>(null)
  if (location) shown.current = location
  const loc = override ?? shown.current

  const fetchQr = useCallback(async (l: Location) => {
    setFailed(false)
    try {
      const data = await apiFetch<{ qrImageBase64: string; refreshAt?: string }>(`/api/locations/${l.id}/qr`)
      if (activeId.current !== l.id) return
      setQr(data)
      if (data.refreshAt) {
        const ms = new Date(data.refreshAt).getTime() - Date.now() - 5000
        if (ms > 0) refreshTimer.current = setTimeout(() => fetchQr(l), ms)
      }
    } catch {
      if (activeId.current === l.id) setFailed(true)
    }
  }, [])

  useEffect(() => {
    if (!location) return
    activeId.current = location.id
    setOverride(null)
    setQr(null)
    fetchQr(location)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => { activeId.current = null; clearInterval(tick); clearTimeout(refreshTimer.current) }
  }, [location, fetchQr])

  const secondsLeft = qr?.refreshAt ? Math.max(0, Math.round((new Date(qr.refreshAt).getTime() - now) / 1000)) : null

  async function changeType(qr_type: 'static' | 'dynamic', ttl?: number) {
    if (!loc) return
    setSaving(true)
    try {
      const { location: updated } = await apiFetch<{ location: Location }>(`/api/locations/${loc.id}/qr-type`, {
        method: 'PATCH', body: JSON.stringify({ qr_type, qr_ttl_minutes: ttl ?? loc.qr_ttl_minutes }),
      })
      setOverride(updated); onChanged(updated)
      clearTimeout(refreshTimer.current); setQr(null); fetchQr(updated)
      toast({ title: qr_type === 'dynamic' ? 'Agora o código muda sozinho' : 'Agora o código é fixo', description: qr_type === 'static' ? 'Imprima este código e cole no local.' : 'Deixe esta tela aberta num tablet ou monitor no local.' })
    } catch (err) {
      toast({ tone: 'error', title: 'Não foi possível mudar', description: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  function fullscreen() { boxRef.current?.requestFullscreen?.().catch(() => {}) }

  function print() {
    if (!qr || !loc) return
    const win = window.open('', '_blank')
    if (!win) return
    const doc = win.document
    doc.title = `QR Code — ${loc.name}`
    doc.body.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;font-family:sans-serif;margin:0'
    const h2 = doc.createElement('h2')
    h2.textContent = loc.name
    const img = doc.createElement('img')
    img.src = qr.qrImageBase64
    img.alt = 'QR Code'
    img.style.cssText = 'width:320px;height:320px'
    const p = doc.createElement('p')
    p.style.cssText = 'margin-top:8px;color:#475569;font-size:14px'
    p.textContent = 'Escaneie com o app Ponto Code'
    doc.body.append(h2, img, p)
    img.onload = () => win.print()
  }

  return (
    <Dialog
      open={!!location}
      onClose={onClose}
      size="sm"
      title={loc?.name ?? ''}
      description={loc?.qr_type === 'dynamic' ? `O código muda a cada ${loc.qr_ttl_minutes} minutos.` : 'Código fixo — pode ser impresso.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Fechar</Button>
          {loc?.qr_type === 'dynamic'
            ? <Button icon={Maximize2} onClick={fullscreen} disabled={!qr}>Tela cheia</Button>
            : <Button icon={Printer} onClick={print} disabled={!qr}>Imprimir</Button>}
        </>
      }
    >
      {/* Fundo branco fixo: QR Code precisa de contraste para ser lido, mesmo no tema escuro */}
      <div ref={boxRef} className="mx-auto flex aspect-square w-full max-w-[280px] items-center justify-center rounded-md border bg-white p-3 [&:fullscreen]:max-w-none [&:fullscreen]:rounded-none [&:fullscreen]:p-[8vmin]">
        {failed ? (
          <div className="text-center text-sm text-danger">
            <p>Não foi possível gerar o QR Code.</p>
            <Button variant="ghost" size="sm" icon={RefreshCw} onClick={() => loc && fetchQr(loc)} className="mt-2">Tentar de novo</Button>
          </div>
        ) : qr ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr.qrImageBase64} alt={`QR Code do local ${loc?.name}`} className="h-full w-full" />
        ) : (
          <Skeleton className="h-full w-full" />
        )}
      </div>
      {secondsLeft !== null && (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-sm text-muted" aria-live="off">
          <Timer className="h-4 w-4" aria-hidden />
          Novo código em <span className="font-semibold tabular-nums text-fg">{Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}</span>
        </p>
      )}
      {loc?.qr_type === 'dynamic' && (
        <p className="mt-3 rounded-sm bg-warning-soft px-3 py-2 text-xs text-warning-soft-fg">
          Este código vence sozinho. Para uso contínuo, deixe esta tela aberta num tablet ou monitor no local.
        </p>
      )}
      {loc && (
        <div className="mt-4 border-t pt-4">
          <QrTypePicker
            value={loc.qr_type as 'static' | 'dynamic'}
            ttl={String(loc.qr_ttl_minutes)}
            disabled={saving}
            onChange={v => v !== loc.qr_type && changeType(v)}
            onTtl={v => changeType('dynamic', Number(v))}
          />
        </div>
      )}
    </Dialog>
  )
}
