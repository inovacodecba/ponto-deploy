// Busca coordenadas a partir do CEP + número (ViaCEP para o endereço, OpenStreetMap para o mapa).
// Roda no navegador de quem cadastra; não passa pelo nosso servidor.

export interface GeoResult {
  latitude: number
  longitude: number
  address: string
  /** 'exact' = achou a rua com o número; 'street' = só a rua; 'area' = só o CEP/bairro */
  precision: 'exact' | 'street' | 'area'
}

interface ViaCep { logradouro: string; bairro: string; localidade: string; uf: string; erro?: boolean | string }

async function nominatim(params: Record<string, string>) {
  const qs = new URLSearchParams({ format: 'jsonv2', limit: '1', countrycodes: 'br', 'accept-language': 'pt-BR', ...params })
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${qs}`)
  if (!res.ok) throw new Error('O serviço de mapas não respondeu. Tente de novo em instantes.')
  const list = (await res.json()) as { lat: string; lon: string }[]
  return list[0] ? { latitude: +(+list[0].lat).toFixed(6), longitude: +(+list[0].lon).toFixed(6) } : null
}

export async function geocodeByCep(cepRaw: string, number: string): Promise<GeoResult> {
  const cep = cepRaw.replace(/\D/g, '')
  if (cep.length !== 8) throw new Error('CEP precisa ter 8 números.')
  const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`)
  if (!r.ok) throw new Error('Não foi possível consultar o CEP agora.')
  const v = (await r.json()) as ViaCep
  if (v.erro) throw new Error('CEP não encontrado.')

  const num = number.trim()
  const address = [v.logradouro && `${v.logradouro}${num ? ', ' + num : ''}`, v.bairro, `${v.localidade}/${v.uf}`].filter(Boolean).join(' - ')
  const base = { city: v.localidade, state: v.uf, country: 'Brasil' }

  if (v.logradouro && num) {
    const hit = await nominatim({ ...base, street: `${num} ${v.logradouro}` })
    if (hit) return { ...hit, address, precision: 'exact' }
  }
  if (v.logradouro) {
    const hit = await nominatim({ ...base, street: v.logradouro })
    if (hit) return { ...hit, address, precision: 'street' }
  }
  const hit = (await nominatim({ postalcode: `${cep.slice(0, 5)}-${cep.slice(5)}`, country: 'Brasil' }))
    ?? (await nominatim({ q: [v.bairro, v.localidade, v.uf].filter(Boolean).join(', ') }))
  if (hit) return { ...hit, address, precision: 'area' }
  throw new Error('Não achamos esse endereço no mapa. Use o link do Google Maps ou as coordenadas.')
}

/** Aceita "-23.53, -47.27", um link do Google Maps (.../@-23.53,-47.27,17z ou ?q=-23.53,-47.27) etc. */
export function parseCoords(text: string): { latitude: number; longitude: number } | null {
  const t = text.trim()
  const patterns = [
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,              // ponto marcado no Google Maps
    /@(-?\d+\.\d+),\s*(-?\d+\.\d+)/,               // centro do mapa
    /[?&](?:q|ll|query|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/,
    /^(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)$/, // "-23.536799, -47.27039"
  ]
  for (const p of patterns) {
    const m = t.match(p)
    if (m) {
      const latitude = +m[1], longitude = +m[2]
      if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) return { latitude, longitude }
    }
  }
  return null
}
