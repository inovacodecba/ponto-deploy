'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Eye, EyeOff } from 'lucide-react'
import { pageVariants } from '@/lib/motion'
import { Input } from '@/components/ui'

export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-10">
      <motion.div variants={pageVariants} initial="initial" animate="animate" className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <span className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-md bg-primary text-xl font-extrabold text-primary-fg" aria-hidden>P</span>
          <p className="text-2xl font-bold tracking-tight text-fg">Ponto Code</p>
          <p className="mt-1 text-sm text-muted">Painel administrativo</p>
        </div>
        <div className="rounded-lg border bg-surface p-6 shadow-md sm:p-7">
          <h1 className="text-lg font-bold text-fg">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          <div className="mt-5">{children}</div>
        </div>
      </motion.div>
    </main>
  )
}

export function Alert({ tone, children }: { tone: 'danger' | 'success'; children: React.ReactNode }) {
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={tone === 'danger' ? 'mb-4 rounded-sm bg-danger-soft px-3 py-2.5 text-sm text-danger-soft-fg' : 'mb-4 rounded-sm bg-success-soft px-3 py-2.5 text-sm text-success-soft-fg'}>
      {children}
    </div>
  )
}

export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input {...props} type={visible ? 'text' : 'password'} className="pr-12" />
      <button
        type="button"
        onClick={() => setVisible(v => !v)}
        aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
        aria-pressed={visible}
        className="absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center text-subtle hover:text-fg"
      >
        {visible ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
      </button>
    </div>
  )
}
