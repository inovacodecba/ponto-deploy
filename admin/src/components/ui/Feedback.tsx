'use client'

import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'
import { clsx } from 'clsx'
import { spring } from '@/lib/motion'
import { Button, type ButtonVariant } from './Button'
import { Dialog } from './Dialog'

/* ---------------- Avisos (toast) ---------------- */

type ToastTone = 'success' | 'error' | 'info'
interface Toast { id: number; title: string; description?: string; tone: ToastTone }

const ToastContext = createContext<(t: Omit<Toast, 'id' | 'tone'> & { tone?: ToastTone }) => void>(() => {})

const toastIcon = { success: CheckCircle2, error: XCircle, info: Info }
const toastColor = { success: 'text-success', error: 'text-danger', info: 'text-primary' }

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setToasts(ts => ts.filter(t => t.id !== id)), [])

  const show = useCallback((t: Omit<Toast, 'id' | 'tone'> & { tone?: ToastTone }) => {
    const id = nextId.current++
    const tone = t.tone ?? 'success'
    setToasts(ts => [...ts.slice(-2), { ...t, id, tone }])
    setTimeout(() => dismiss(id), tone === 'error' ? 6000 : 2800)
  }, [dismiss])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--nav-height)+12px+env(safe-area-inset-bottom))] z-toast flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:px-6"
      >
        <AnimatePresence initial={false}>
          {toasts.map(t => {
            const Icon = toastIcon[t.tone]
            return (
              <motion.div
                key={t.id}
                layout
                role={t.tone === 'error' ? 'alert' : 'status'}
                initial={{ opacity: 0, y: 24, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1, transition: spring }}
                exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
                onClick={() => dismiss(t.id)}
                className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-md border bg-surface px-4 py-3 shadow-lg"
              >
                <Icon className={clsx('mt-0.5 h-5 w-5 shrink-0', toastColor[t.tone])} aria-hidden />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-fg">{t.title}</p>
                  {t.description && <p className="mt-0.5 text-sm text-muted">{t.description}</p>}
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)

/* ---------------- Confirmação ---------------- */

interface ConfirmOptions {
  title: string
  description?: React.ReactNode
  confirmLabel: string
  cancelLabel?: string
  tone?: 'danger' | 'primary' | 'success'
}

const ConfirmContext = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false)

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null)
  const [open, setOpen] = useState(false)
  const resolver = useRef<(v: boolean) => void>()

  const confirm = useCallback((o: ConfirmOptions) => {
    setOptions(o)
    setOpen(true)
    return new Promise<boolean>(resolve => { resolver.current = resolve })
  }, [])

  function close(result: boolean) {
    setOpen(false)
    resolver.current?.(result)
    resolver.current = undefined
  }

  const variant: ButtonVariant = options?.tone === 'danger' ? 'danger' : options?.tone === 'success' ? 'success' : 'primary'

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog
        open={open}
        onClose={() => close(false)}
        size="sm"
        title={options?.title ?? ''}
        description={options?.description}
        footer={
          <>
            <Button variant="secondary" onClick={() => close(false)}>{options?.cancelLabel ?? 'Cancelar'}</Button>
            <Button variant={variant} onClick={() => close(true)} icon={options?.tone === 'danger' ? AlertTriangle : undefined}>
              {options?.confirmLabel}
            </Button>
          </>
        }
      />
    </ConfirmContext.Provider>
  )
}

export const useConfirm = () => useContext(ConfirmContext)
