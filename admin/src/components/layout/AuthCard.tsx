'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Eye, EyeOff } from 'lucide-react'
import { pageVariants } from '@/lib/motion'
import { Input, PunchIllustration } from '@/components/ui'

interface AuthCardProps {
  title: string
  subtitle?: string
  children: React.ReactNode
  /** Quando true, a tela "sobe" e some; onLeft é chamado no fim da animação. */
  leaving?: boolean
  onLeft?: () => void
}

/** Tela de entrada: painel de boas-vindas com formas orgânicas + formulário. */
export function AuthCard({ title, subtitle, children, leaving = false, onLeft }: AuthCardProps) {
  return (
    <motion.main
      className="relative min-h-dvh overflow-hidden bg-bg lg:grid lg:grid-cols-[1.1fr_1fr]"
      initial={false}
      animate={leaving ? { y: '-100%', opacity: 0.6, transition: { duration: 0.6, ease: [0.7, 0, 0.3, 1] } } : { y: 0 }}
      onAnimationComplete={() => { if (leaving) onLeft?.() }}
    >
      {/* Painel de boas-vindas */}
      <section className="relative isolate overflow-hidden bg-primary px-6 pb-20 pt-[calc(2rem+env(safe-area-inset-top))] text-primary-fg lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Waves />
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-sm bg-primary-fg/15 text-lg font-extrabold" aria-hidden>P</span>
          <span className="text-lg font-bold">Ponto Code</span>
        </div>
        <motion.div variants={pageVariants} initial="initial" animate="animate" className="mt-8 max-w-md lg:mt-0">
          <p className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">Seja bem-vindo!</p>
          <p className="mt-3 text-base opacity-90 lg:text-lg">Registro de ponto simples, seguro e dentro da lei — direto do celular.</p>
        </motion.div>
        <PunchIllustration className="pointer-events-none absolute -bottom-2 right-0 hidden w-[58%] max-w-[420px] opacity-95 lg:block [&_.fill-primary]:fill-primary-fg [&_.fill-primary\/10]:fill-primary-fg/10" />
        <p className="hidden text-sm opacity-75 lg:block">© {new Date().getFullYear()} Ponto Code</p>
      </section>

      {/* Formulário */}
      <section className="relative z-[1] -mt-12 flex justify-center px-4 pb-10 lg:mt-0 lg:items-center lg:px-12">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.45, delay: 0.1, ease: [0.2, 0.8, 0.2, 1] } }}
          className="w-full max-w-sm rounded-xl border bg-surface p-6 shadow-lg sm:p-7 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none"
        >
          <h1 className="text-xl font-bold text-fg lg:text-2xl">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          <div className="mt-5">{children}</div>
        </motion.div>
      </section>
    </motion.main>
  )
}

/** Formas orgânicas em movimento lento ao fundo do painel de boas-vindas. */
function Waves() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      <motion.svg
        viewBox="0 0 600 600" preserveAspectRatio="none" className="absolute -right-24 -top-24 h-[140%] w-[90%] opacity-25"
        animate={{ rotate: [0, 6, 0] }} transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
      >
        <path d="M421 61c74 41 140 117 132 195-8 79-90 160-178 196-88 37-182 29-246-21C65 381 31 287 56 205 80 123 163 52 250 33c58-12 117-6 171 28z" className="fill-primary-fg/30" />
      </motion.svg>
      <motion.svg
        viewBox="0 0 600 600" preserveAspectRatio="none" className="absolute -bottom-40 -left-32 h-[90%] w-[80%] opacity-20"
        animate={{ rotate: [0, -8, 0] }} transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
      >
        <path d="M393 89c60 37 108 105 104 172-5 67-62 134-131 169-69 36-150 40-205 4-55-37-84-114-73-184 11-69 63-131 128-160 63-28 117-38 177-1z" className="fill-primary-fg/40" />
      </motion.svg>
      {/* borda ondulada que encaixa no formulário (celular) */}
      <svg viewBox="0 0 1440 120" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-16 w-full lg:hidden">
        <path d="M0 64c180 48 360 64 540 32S900 8 1080 24s270 56 360 72v24H0z" className="fill-bg" />
      </svg>
    </div>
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
