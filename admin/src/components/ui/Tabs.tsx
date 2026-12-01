'use client'

import { useId } from 'react'
import { clsx } from 'clsx'
import { motion } from 'framer-motion'
import { softSpring } from '@/lib/motion'

interface TabItem<T extends string> {
  value: T
  label: string
  count?: number
}

export function Tabs<T extends string>({ items, value, onChange, label, className }: {
  items: TabItem<T>[]
  value: T
  onChange: (v: T) => void
  label: string
  className?: string
}) {
  const indicatorId = useId()

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const next = items[(index + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length]
    onChange(next.value)
    ;(e.currentTarget.parentElement?.querySelector(`[data-value="${next.value}"]`) as HTMLElement | null)?.focus()
  }

  return (
    <div role="tablist" aria-label={label} className={clsx('flex w-full rounded-sm bg-surface-2 p-1 sm:w-auto sm:inline-flex', className)}>
      {items.map((item, i) => {
        const active = item.value === value
        return (
          <button
            key={item.value}
            role="tab"
            type="button"
            data-value={item.value}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={e => onKeyDown(e, i)}
            className={clsx(
              'relative flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[calc(var(--radius-sm)-4px)] px-3 text-sm font-medium sm:flex-none',
              'transition-colors ease-out',
              active ? 'text-fg' : 'text-muted hover:text-fg',
            )}
          >
            {active && (
              <motion.span
                layoutId={indicatorId}
                transition={softSpring}
                className="absolute inset-0 rounded-[calc(var(--radius-sm)-4px)] bg-surface shadow-sm"
              />
            )}
            <span className="relative">{item.label}</span>
            {item.count !== undefined && (
              <span className={clsx('relative rounded-full px-1.5 text-xs tabular-nums', active ? 'bg-primary-soft text-primary-soft-fg' : 'bg-border/60')}>
                {item.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
