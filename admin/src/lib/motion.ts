import { useEffect, useRef } from 'react'
import type { Transition, Variants } from 'framer-motion'

export const ease = [0.2, 0.8, 0.2, 1] as const

export const spring: Transition = { type: 'spring', stiffness: 520, damping: 32, mass: 0.8 }
export const softSpring: Transition = { type: 'spring', stiffness: 380, damping: 34 }

export const pageVariants: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.28, ease } },
}

/** Entrada em sequência: atraso pequeno por posição, limitado para listas longas. */
export function staggerIn(index: number) {
  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.24, ease, delay: Math.min(index, 8) * 0.04 },
  }
}

/**
 * Só anima itens que aparecem pela primeira vez. Filtrar, buscar ou atualizar a lista
 * não faz os itens já vistos piscarem de novo. Na primeira carga, entram em sequência.
 */
export function useEnterOnce() {
  const seen = useRef(new Set<string>())
  const hadItems = useRef(false)
  const renderedNow = new Set<string>()

  useEffect(() => {
    renderedNow.forEach(id => seen.current.add(id))
    if (renderedNow.size) hadItems.current = true
  })

  return (id: string, index: number) => {
    renderedNow.add(id)
    if (seen.current.has(id)) return { initial: false as const }
    return staggerIn(hadItems.current ? 0 : index)
  }
}
