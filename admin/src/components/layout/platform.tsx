'use client'

import { createContext, useContext, useState } from 'react'
import Link from 'next/link'
import { clsx } from 'clsx'
import { Building2, Check, ChevronsUpDown, Loader2, Settings2 } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { Dialog, buttonClasses, useToast } from '@/components/ui'

export interface CompanyRef { id: string; name: string }
export interface PlatformInfo {
  isPlatformAdmin: boolean
  activeCompany?: CompanyRef | null
  companies?: CompanyRef[]
}

const PlatformContext = createContext<PlatformInfo>({ isPlatformAdmin: false })
export const PlatformProvider = PlatformContext.Provider
export const usePlatform = () => useContext(PlatformContext)

/** Troca a empresa que o dono está vendo e recarrega tudo, para nenhum dado da anterior ficar na tela. */
export async function switchCompany(companyId: string) {
  await apiFetch('/api/platform/active-company', { method: 'POST', body: JSON.stringify({ company_id: companyId }) })
  window.location.assign('/dashboard')
}

export function CompanySwitcher() {
  const { activeCompany, companies = [], isPlatformAdmin } = usePlatform()
  const [open, setOpen] = useState(false)
  const [switching, setSwitching] = useState<string | null>(null)
  const toast = useToast()

  async function choose(id: string) {
    if (id === activeCompany?.id) { setOpen(false); return }
    setSwitching(id)
    try {
      await switchCompany(id)
    } catch (err) {
      setSwitching(null)
      toast({ tone: 'error', title: 'Não foi possível trocar de empresa', description: (err as Error).message })
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-[48px] w-full items-center gap-3 rounded-sm border bg-surface-2/60 px-3 py-1.5 text-left transition-colors hover:bg-surface-2"
      >
        <Building2 className="h-5 w-5 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-medium uppercase tracking-wide text-subtle">Vendo a empresa</span>
          <span className="block truncate text-sm font-semibold text-fg">{activeCompany?.name ?? '—'}</span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
        <span className="sr-only">Trocar de empresa</span>
      </button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        size="sm"
        title="Trocar de empresa"
        description="Você vê os dados de uma empresa por vez."
        footer={isPlatformAdmin && (
          <Link href="/companies" onClick={() => setOpen(false)} className={buttonClasses('secondary')}>
            <Settings2 className="h-4 w-4" aria-hidden />Gerenciar empresas
          </Link>
        )}
      >
        <ul className="space-y-1.5">
          {companies.map(c => {
            const active = c.id === activeCompany?.id
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => choose(c.id)}
                  disabled={!!switching}
                  aria-current={active ? 'true' : undefined}
                  className={clsx(
                    'flex h-12 w-full items-center gap-3 rounded-sm px-3 text-left text-sm font-medium transition-colors disabled:opacity-60',
                    active ? 'bg-primary-soft text-primary-soft-fg' : 'text-fg hover:bg-surface-2',
                  )}
                >
                  <Building2 className="h-5 w-5 shrink-0" aria-hidden />
                  <span className="flex-1 truncate">{c.name}</span>
                  {switching === c.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : active && <Check className="h-4 w-4" aria-hidden />}
                </button>
              </li>
            )
          })}
        </ul>
      </Dialog>
    </>
  )
}
