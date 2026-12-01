'use client'

import { createContext, forwardRef, useContext, useId } from 'react'
import { clsx } from 'clsx'
import { ChevronDown } from 'lucide-react'

const FieldContext = createContext<{ id?: string; describedBy?: string; invalid?: boolean }>({})

interface FieldProps {
  label: string
  hint?: string
  error?: string
  required?: boolean
  className?: string
  children: React.ReactNode
}

export function Field({ label, hint, error, required, className, children }: FieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  return (
    <FieldContext.Provider value={{ id, describedBy: hint || error ? hintId : undefined, invalid: !!error }}>
      <div className={clsx('space-y-1.5', className)}>
        <label htmlFor={id} className="block text-sm font-medium text-fg">
          {label}
          {required && <span className="text-danger" aria-hidden> *</span>}
        </label>
        {children}
        {(error || hint) && (
          <p id={hintId} className={clsx('text-xs', error ? 'text-danger' : 'text-subtle')}>
            {error ?? hint}
          </p>
        )}
      </div>
    </FieldContext.Provider>
  )
}

// text-base (16px) evita o zoom automático do iPhone ao tocar no campo
export const controlClasses =
  'block w-full h-11 rounded-sm border bg-surface px-3 text-base text-fg placeholder:text-subtle ' +
  'transition-[border-color,box-shadow] ease-out ' +
  'focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/20 ' +
  'disabled:opacity-60 aria-[invalid=true]:border-danger'

function useFieldProps(props: Pick<React.AriaAttributes, 'aria-describedby' | 'aria-invalid'> & { id?: string }) {
  const ctx = useContext(FieldContext)
  return {
    id: props.id ?? ctx.id,
    'aria-describedby': props['aria-describedby'] ?? ctx.describedBy,
    'aria-invalid': props['aria-invalid'] ?? (ctx.invalid || undefined),
  }
}

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={clsx(controlClasses, className)} {...props} {...useFieldProps(props)} />
})

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, rows = 3, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={clsx(controlClasses, 'h-auto py-2.5 resize-y', className)}
      {...props}
      {...useFieldProps(props)}
    />
  )
})

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...props },
  ref,
) {
  return (
    <div className="relative">
      <select
        ref={ref}
        className={clsx(controlClasses, 'appearance-none pr-10', className)}
        {...props}
        {...useFieldProps(props)}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden />
    </div>
  )
})
