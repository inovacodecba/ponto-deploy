'use client'

import { useEffect, useState } from 'react'
import { clsx } from 'clsx'
import { AlertTriangle, Check, RefreshCw } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { Button, Card, EmptyState, PageHeader, Skeleton, useToast } from '@/components/ui'

type BalanceView = 'all' | 'overtime' | 'deficit' | 'hidden' | 'punches_only'

const OPTIONS: { value: BalanceView; title: string; description: string }[] = [
  { value: 'all',      title: 'Mostrar o saldo completo',   description: 'O funcionário vê se tem horas extras ou se está devendo horas.' },
  { value: 'overtime', title: 'Só horas extras',            description: 'Aparece apenas quando o saldo está positivo.' },
  { value: 'deficit',  title: 'Só horas devendo',           description: 'Aparece apenas quando o saldo está negativo.' },
  { value: 'hidden',   title: 'Não mostrar o saldo',        description: 'O funcionário vê as batidas e as horas trabalhadas no mês.' },
  { value: 'punches_only', title: 'Mostrar somente o ponto', description: 'O funcionário vê só o botão de bater ponto e as batidas do dia, sem horas do mês.' },
]

export default function SettingsPage() {
  const [settings, setSettings] = useState<{ name: string; employee_balance_view: BalanceView } | null>(null)
  const [error, setError]       = useState<string | false>(false)
  const [saving, setSaving]     = useState<BalanceView | null>(null)
  const toast = useToast()

  async function load() {
    setError(false)
    try {
      setSettings(await apiFetch('/api/company/settings'))
    } catch (err) {
      setError((err as Error).message)
    }
  }

  useEffect(() => { load() }, [])

  async function choose(value: BalanceView) {
    if (!settings || value === settings.employee_balance_view) return
    const previous = settings.employee_balance_view
    setSettings({ ...settings, employee_balance_view: value })
    setSaving(value)
    try {
      await apiFetch('/api/company/settings', { method: 'PATCH', body: JSON.stringify({ employee_balance_view: value }) })
      toast({ title: 'Configuração salva' })
    } catch (err) {
      setSettings(s => (s ? { ...s, employee_balance_view: previous } : s))
      toast({ tone: 'error', title: 'Não foi possível salvar', description: (err as Error).message })
    } finally {
      setSaving(null)
    }
  }

  return (
    <>
      <PageHeader title="App do funcionário" subtitle={settings ? `O que a equipe da ${settings.name} vê ao bater ponto` : 'Carregando…'} />

      {error ? (
        <Card>
          <EmptyState tone="danger" icon={AlertTriangle} title="Não foi possível carregar" description={`Detalhe: ${error}`} action={<Button variant="secondary" icon={RefreshCw} onClick={load}>Tentar de novo</Button>} />
        </Card>
      ) : (
        <Card as="section" aria-labelledby="balance-title" className="p-4 sm:p-5">
          <h2 id="balance-title" className="font-semibold text-fg">O que o funcionário vê das horas</h2>
          <p className="mt-1 text-sm text-muted">Salva na hora em que você escolhe.</p>
          <div role="radiogroup" aria-labelledby="balance-title" className="mt-4 space-y-2">
            {!settings
              ? [0, 1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)
              : OPTIONS.map(o => {
                  const active = settings.employee_balance_view === o.value
                  return (
                    <button
                      key={o.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => choose(o.value)}
                      className={clsx(
                        'flex w-full items-start gap-3 rounded-sm border p-3 text-left transition-colors',
                        active ? 'border-primary bg-primary-soft' : 'hover:bg-surface-2',
                      )}
                    >
                      <span className={clsx('mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', active ? 'border-primary bg-primary text-primary-fg' : 'border-border')}>
                        {active && <Check className="h-3 w-3" aria-hidden />}
                      </span>
                      <span className="min-w-0">
                        <span className={clsx('block text-sm font-semibold', active ? 'text-primary-soft-fg' : 'text-fg')}>
                          {o.title}{saving === o.value && ' · salvando…'}
                        </span>
                        <span className="block text-sm text-muted">{o.description}</span>
                      </span>
                    </button>
                  )
                })}
          </div>
        </Card>
      )}
    </>
  )
}
