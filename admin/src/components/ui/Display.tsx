'use client'

import { clsx } from 'clsx'
import type { LucideIcon } from 'lucide-react'

export function Card({ className, children, as: As = 'div', ...rest }: React.HTMLAttributes<HTMLElement> & { as?: 'div' | 'section' | 'li' | 'article' }) {
  return (
    <As className={clsx('rounded-md border bg-surface shadow-sm', className)} {...rest}>
      {children}
    </As>
  )
}

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger'

const toneClasses: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-muted',
  primary: 'bg-primary-soft text-primary-soft-fg',
  success: 'bg-success-soft text-success-soft-fg',
  warning: 'bg-warning-soft text-warning-soft-fg',
  danger:  'bg-danger-soft text-danger-soft-fg',
}

export function Badge({ tone = 'neutral', icon: Icon, children, className }: { tone?: Tone; icon?: LucideIcon; children: React.ReactNode; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold', toneClasses[tone], className)}>
      {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />}
      {children}
    </span>
  )
}

/** Botão de filtro liga/desliga. */
export function Chip({ active, count, children, onClick }: { active: boolean; count?: number; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium',
        'transition-[transform,background-color,color,border-color] ease-out active:scale-[0.96] motion-reduce:active:scale-100',
        active ? 'border-transparent bg-primary-soft text-primary-soft-fg' : 'bg-surface text-muted hover:text-fg hover:bg-surface-2',
      )}
    >
      {children}
      {count !== undefined && (
        <span className={clsx('rounded-full px-1.5 text-xs tabular-nums', active ? 'bg-primary/15' : 'bg-surface-2')}>{count}</span>
      )}
    </button>
  )
}

/** Linha de chips com rolagem horizontal própria (a página nunca rola de lado). */
export function ChipRow({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      {children}
    </div>
  )
}

export function Avatar({ name, className }: { name?: string | null; className?: string }) {
  const initials = (name ?? '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p[0]?.toUpperCase())
    .join('')
  return (
    <span aria-hidden className={clsx('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary-soft-fg', className)}>
      {initials || '?'}
    </span>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={clsx('animate-pulse rounded-sm bg-surface-2', className)} />
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Carregando" className="divide-y">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="h-10 w-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-4 w-12" />
        </div>
      ))}
    </div>
  )
}

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
  tone?: 'neutral' | 'danger'
  className?: string
}

export function EmptyState({ icon: Icon, title, description, action, tone = 'neutral', className }: EmptyStateProps) {
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={clsx('flex flex-col items-center px-6 py-12 text-center', className)}>
      <span className={clsx('mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full', tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-surface-2 text-subtle')}>
        <Icon className="h-7 w-7" aria-hidden />
      </span>
      <p className="text-base font-semibold text-fg">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="mb-5 flex items-start justify-between gap-3 sm:mb-6">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-fg sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}

export function Switch({ checked, onChange, label, description, disabled }: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  description?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-[48px] w-full items-center justify-between gap-4 py-2 text-left disabled:opacity-50"
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-fg">{label}</span>
        {description && <span className="block text-xs text-subtle">{description}</span>}
      </span>
      <span
        aria-hidden
        className={clsx(
          'relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors ease-out',
          checked ? 'bg-primary' : 'bg-border',
        )}
      >
        <span
          className={clsx(
            'absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition-transform ease-out',
            checked ? 'translate-x-[22px]' : 'translate-x-0.5',
          )}
        />
      </span>
    </button>
  )
}
