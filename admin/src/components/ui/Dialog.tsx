'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { X } from 'lucide-react'
import { clsx } from 'clsx'
import { useIsDesktop } from '@/lib/hooks'
import { ease, softSpring } from '@/lib/motion'
import { IconButton } from './Button'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: React.ReactNode
  children?: React.ReactNode
  footer?: React.ReactNode
  /** Largura no computador. */
  size?: 'sm' | 'md'
  /** Conteúdo extra no cabeçalho (ex.: "Salvo"). */
  headerAside?: React.ReactNode
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/** Janela central no computador; gaveta que sobe de baixo no celular. */
export function Dialog({ open, onClose, title, description, children, footer, size = 'md', headerAside }: DialogProps) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <DialogPanel onClose={onClose} title={title} description={description} footer={footer} size={size} headerAside={headerAside}>
          {children}
        </DialogPanel>
      )}
    </AnimatePresence>,
    document.body,
  )
}

function DialogPanel({ onClose, title, description, children, footer, size, headerAside }: Omit<DialogProps, 'open'>) {
  const isDesktop = useIsDesktop()
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descId = useId()
  const dragControls = useDragControls()
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'

    // No celular não foca o campo (abriria o teclado por cima da gaveta)
    const desktop = window.matchMedia('(min-width: 640px)').matches
    const firstField = desktop ? panelRef.current?.querySelector<HTMLElement>('input,select,textarea') : null
    ;(firstField ?? panelRef.current)?.focus({ preventScroll: true })

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.stopPropagation(); onCloseRef.current() }
      if (e.key !== 'Tab' || !panelRef.current) return
      const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(n => n.offsetParent !== null)
      if (nodes.length === 0) return
      const first = nodes[0], last = nodes[nodes.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      previouslyFocused?.focus?.({ preventScroll: true })
    }
  }, [])

  const panelMotion = isDesktop
    ? {
        initial: { opacity: 0, scale: 0.96, y: 12 },
        animate: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.22, ease } },
        exit:    { opacity: 0, scale: 0.97, y: 8, transition: { duration: 0.15, ease } },
      }
    : {
        initial: { y: '100%' },
        animate: { y: 0, transition: softSpring },
        exit:    { y: '100%', transition: { duration: 0.22, ease } },
      }

  return (
    <div className="fixed inset-0 z-overlay flex items-end justify-center sm:items-center sm:p-6">
      <motion.div
        aria-hidden
        className="absolute inset-0 bg-overlay/50"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.2 } }}
        exit={{ opacity: 0, transition: { duration: 0.18 } }}
        onClick={onClose}
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        {...panelMotion}
        drag={isDesktop ? false : 'y'}
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => { if (info.offset.y > 120 || info.velocity.y > 600) onClose() }}
        className={clsx(
          'relative flex w-full flex-col bg-surface shadow-lg outline-none',
          'max-h-[92dvh] rounded-t-xl sm:max-h-[85vh] sm:rounded-lg',
          size === 'sm' ? 'sm:max-w-sm' : 'sm:max-w-lg',
        )}
      >
        {!isDesktop && (
          <div
            className="flex cursor-grab touch-none justify-center pb-1 pt-2.5 active:cursor-grabbing"
            onPointerDown={e => dragControls.start(e)}
            aria-hidden
          >
            <span className="h-1.5 w-10 rounded-full bg-border" />
          </div>
        )}
        <div className="flex items-start gap-3 px-5 pb-2 pt-3 sm:pt-5">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-bold text-fg">{title}</h2>
            {description && <div id={descId} className="mt-1 text-sm text-muted">{description}</div>}
          </div>
          {headerAside}
          <IconButton icon={X} label="Fechar" onClick={onClose} className="-mr-2 -mt-1.5" />
        </div>
        {children && <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-4 pt-2">{children}</div>}
        {footer && (
          <div className="flex gap-3 border-t px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:justify-end sm:pb-3 [&>*]:flex-1 sm:[&>*]:flex-none">
            {footer}
          </div>
        )}
      </motion.div>
    </div>
  )
}
