'use client'

import { useCallback, useEffect, useState } from 'react'

const PREFIX = 'pc:'

/** Estado que fica salvo no aparelho (localStorage). */
export function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PREFIX + key)
      if (raw !== null) {
        const parsed = JSON.parse(raw)
        const isObj = (x: unknown) => typeof x === 'object' && x !== null && !Array.isArray(x)
        // Mescla com o padrão para que opções novas apareçam mesmo com preferência antiga salva
        setValue(isObj(initial) && isObj(parsed) ? { ...initial, ...parsed } : parsed)
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const update = useCallback((next: T | ((prev: T) => T)) => {
    setValue(prev => {
      const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next
      try { localStorage.setItem(PREFIX + key, JSON.stringify(resolved)) } catch {}
      return resolved
    })
  }, [key])

  return [value, update] as const
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mql = window.matchMedia(query)
    const onChange = () => setMatches(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [query])
  return matches
}

export const useIsDesktop = () => useMediaQuery('(min-width: 640px)')

export function useDebouncedValue<T>(value: T, ms = 250) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return debounced
}

/** Remove acentos e caixa para busca ("João" encontra "joao"). */
export function normalize(text?: string | null) {
  return (text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}
