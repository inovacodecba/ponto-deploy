'use client'

import { useState } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { controlClasses } from './Field'
import { Button, IconButton } from './Button'
import { Dialog } from './Dialog'
import { Switch } from './Display'

export function SearchInput({ value, onChange, placeholder, label }: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  label: string
}) {
  return (
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className={`${controlClasses} pl-9 pr-10`}
      />
      {value && (
        <button
          type="button"
          aria-label="Limpar busca"
          onClick={() => onChange('')}
          className="absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center text-subtle hover:text-fg"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  )
}

export interface ViewOption<K extends string> { key: K; label: string; description?: string }

/** Botão "Exibir": liga/desliga o que aparece na tela. A escolha fica salva no aparelho. */
export function ViewOptions<K extends string>({ options, value, onChange }: {
  options: ViewOption<K>[]
  value: Record<K, boolean>
  onChange: (next: Record<K, boolean>) => void
}) {
  const [open, setOpen] = useState(false)
  const hidden = options.filter(o => !value[o.key]).length

  return (
    <>
      <IconButton
        icon={SlidersHorizontal}
        label={hidden ? `Exibir (${hidden} oculto${hidden > 1 ? 's' : ''})` : 'Exibir'}
        variant="secondary"
        badge={hidden || undefined}
        onClick={() => setOpen(true)}
      />
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        size="sm"
        title="O que exibir"
        description="Sua escolha fica salva neste aparelho."
        footer={<Button onClick={() => setOpen(false)}>Pronto</Button>}
      >
        <div className="divide-y">
          {options.map(o => (
            <Switch
              key={o.key}
              label={o.label}
              description={o.description}
              checked={value[o.key]}
              onChange={next => onChange({ ...value, [o.key]: next })}
            />
          ))}
        </div>
      </Dialog>
    </>
  )
}
