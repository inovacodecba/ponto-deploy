'use client'

import { forwardRef } from 'react'
import { clsx } from 'clsx'
import { Loader2, type LucideIcon } from 'lucide-react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-soft' | 'success'
type Size = 'md' | 'sm'

const base =
  'inline-flex items-center justify-center gap-2 font-semibold select-none whitespace-nowrap ' +
  'transition-[transform,background-color,color,border-color,opacity] ease-out ' +
  'active:scale-[0.97] motion-reduce:active:scale-100 ' +
  'disabled:opacity-50 disabled:pointer-events-none'

const variants: Record<ButtonVariant, string> = {
  primary:       'bg-primary text-primary-fg hover:bg-primary-hover shadow-sm',
  secondary:     'bg-surface text-fg border hover:bg-surface-2',
  ghost:         'text-muted hover:bg-surface-2 hover:text-fg',
  danger:        'bg-danger text-danger-fg hover:bg-danger-hover shadow-sm',
  'danger-soft': 'bg-danger-soft text-danger-soft-fg hover:bg-danger hover:text-danger-fg',
  success:       'bg-success text-success-fg hover:bg-success-hover shadow-sm',
}

const sizes: Record<Size, string> = {
  md: 'h-11 px-4 text-sm rounded-sm',
  sm: 'h-10 px-3 text-sm rounded-sm',
}

export function buttonClasses(variant: ButtonVariant = 'primary', size: Size = 'md', className?: string) {
  return clsx(base, variants[variant], sizes[size], className)
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: Size
  icon?: LucideIcon
  loading?: boolean
  block?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon: Icon, loading, block, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, size, clsx(block && 'w-full', className))}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : Icon && <Icon className="h-4 w-4" aria-hidden />}
      {children}
    </button>
  )
})

interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: LucideIcon
  /** Texto lido por leitores de tela e mostrado ao passar o mouse. Obrigatório. */
  label: string
  variant?: 'ghost' | 'secondary' | 'danger-ghost'
  badge?: number
  iconClassName?: string
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, variant = 'ghost', badge, iconClassName, className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={clsx(
        'relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm',
        'transition-[transform,background-color,color] ease-out active:scale-[0.94] motion-reduce:active:scale-100',
        'disabled:opacity-40 disabled:pointer-events-none',
        variant === 'ghost' && 'text-muted hover:bg-surface-2 hover:text-fg',
        variant === 'secondary' && 'border bg-surface text-fg hover:bg-surface-2',
        variant === 'danger-ghost' && 'text-danger hover:bg-danger-soft',
        className,
      )}
      {...rest}
    >
      <Icon className={clsx('h-5 w-5', iconClassName)} aria-hidden />
      {!!badge && (
        <span className="absolute right-1 top-1 min-w-[18px] rounded-full bg-primary px-1 text-center text-[11px] font-bold leading-[18px] text-primary-fg">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  )
})
