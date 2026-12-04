'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { clsx } from 'clsx'
import { Building2, CalendarClock, KeyRound, Smartphone, ClipboardCheck, FileBarChart, LayoutDashboard, LogOut, MapPin, Moon, ShieldAlert, Sun, Users, type LucideIcon } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { apiFetch } from '@/lib/api'
import { useTheme } from '@/lib/theme'
import { pageVariants, softSpring } from '@/lib/motion'
import { Button, IconButton, useConfirm } from '@/components/ui'
import { AuthCard } from './AuthCard'
import { ChangePasswordDialog, ForcePasswordChange } from './ChangePassword'
import { CompanySwitcher, PlatformProvider, type PlatformInfo } from './platform'

export const PENDING_CHANGED = 'pc:pending-adjustments-changed'

interface NavItem { href: string; label: string; icon: LucideIcon }

const NAV: NavItem[] = [
  { href: '/dashboard',   label: 'Painel',     icon: LayoutDashboard },
  { href: '/adjustments', label: 'Ajustes',    icon: ClipboardCheck },
  { href: '/employees',   label: 'Equipe',     icon: Users },
  { href: '/locations',   label: 'Locais',     icon: MapPin },
  { href: '/reports',     label: 'Relatórios', icon: FileBarChart },
]

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router   = useRouter()
  const pathname = usePathname()
  const [access, setAccess]     = useState<'loading' | 'ok' | 'denied'>('loading')
  const [platformInfo, setPlatformInfo] = useState<PlatformInfo>({ isPlatformAdmin: false })
  const platform = platformInfo.isPlatformAdmin
  const multiCompany = (platformInfo.companies?.length ?? 0) > 1
  const [pending, setPending]   = useState(0)
  const ready = access === 'ok'

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) { router.replace('/auth'); return }
      const [me, plat] = await Promise.all([
        supabase.from('employees').select('role').eq('id', session.user.id).maybeSingle(),
        apiFetch<PlatformInfo>('/api/platform/me').catch((): PlatformInfo => ({ isPlatformAdmin: false })),
      ])
      const role = me.data?.role
      setPlatformInfo(plat)
      setAccess(role === 'admin' || role === 'manager' || plat.isPlatformAdmin ? 'ok' : 'denied')
    })
  }, [router])

  // Contador de ajustes pendentes no menu; atualiza ao trocar de tela ou ao revisar um ajuste
  useEffect(() => {
    if (!ready) return
    const refresh = () =>
      Promise.all([
        supabase.from('time_adjustments').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('justifications').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      ]).then(([a, j]) => setPending((a.count ?? 0) + (j.count ?? 0)))
    refresh()
    window.addEventListener(PENDING_CHANGED, refresh)
    return () => window.removeEventListener(PENDING_CHANGED, refresh)
  }, [ready, pathname])

  if (access === 'denied') {
    // Funcionário comum bate ponto pela página /ponto
    if (typeof window !== 'undefined') window.location.replace('/ponto')
    return <NoAccess />
  }

  if (!ready) {
    return (
      <div role="status" aria-label="Carregando" className="flex min-h-dvh items-center justify-center">
        <span className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <PlatformProvider value={platformInfo}>
    <div className="min-h-dvh md:flex">
      <Sidebar pathname={pathname} pending={pending} platform={platform} multiCompany={multiCompany} />
      <div className="min-w-0 flex-1">
        <MobileTopBar />
        {multiCompany && <div className="border-b bg-surface px-4 py-2 md:hidden"><CompanySwitcher /></div>}
        <main className="mx-auto w-full max-w-6xl px-4 pb-[calc(var(--nav-height)+24px+env(safe-area-inset-bottom))] pt-4 sm:px-6 md:px-8 md:pb-10 md:pt-8">
          <motion.div key={pathname} variants={pageVariants} initial="initial" animate="animate">
            {children}
          </motion.div>
        </main>
      </div>
      <BottomNav pathname={pathname} pending={pending} />
      <ForcePasswordChange />
    </div>
    </PlatformProvider>
  )
}

function NoAccess() {
  const router = useRouter()
  return (
    <AuthCard title="Painel só para gestores">
      <div className="flex flex-col items-center text-center">
        <ShieldAlert className="mb-3 h-10 w-10 text-warning" aria-hidden />
        <p className="text-sm text-muted">Sua conta é de funcionário. Para bater ponto e ver seu histórico, use o app Ponto Code no celular.</p>
        <Button
          variant="secondary"
          block
          className="mt-5"
          onClick={async () => { await supabase.auth.signOut({ scope: 'local' }); router.replace('/auth') }}
        >
          Sair
        </Button>
      </div>
    </AuthCard>
  )
}

function useSignOut() {
  const router  = useRouter()
  const confirm = useConfirm()
  return async () => {
    const ok = await confirm({ title: 'Sair do painel?', confirmLabel: 'Sair', tone: 'primary' })
    if (!ok) return
    await supabase.auth.signOut({ scope: 'local' })
    router.replace('/auth')
  }
}

function ChangePasswordButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <IconButton icon={KeyRound} label="Trocar senha" onClick={() => setOpen(true)} />
      <ChangePasswordDialog open={open} onClose={() => setOpen(false)} />
    </>
  )
}

function ThemeToggle() {
  const { theme, toggle } = useTheme()
  return <IconButton icon={theme === 'dark' ? Sun : Moon} label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'} onClick={toggle} />
}

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-sm bg-primary text-sm font-extrabold text-primary-fg" aria-hidden>P</span>
      <span className="font-bold text-fg">Ponto Code</span>
    </div>
  )
}

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + '/')

function Sidebar({ pathname, pending, platform, multiCompany }: { pathname: string; pending: number; platform: boolean; multiCompany: boolean }) {
  const signOut = useSignOut()
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-surface md:flex">
      <div className="flex h-16 items-center border-b px-5"><Logo /></div>
      {multiCompany && <div className="border-b p-3"><CompanySwitcher /></div>}
      <nav aria-label="Menu principal" className="flex-1 space-y-1 p-3">
        {NAV.map(item => {
          const active = isActive(pathname, item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={clsx(
                'relative flex h-11 items-center gap-3 rounded-sm px-3 text-sm font-medium transition-colors',
                active ? 'text-primary-soft-fg' : 'text-muted hover:bg-surface-2 hover:text-fg',
              )}
            >
              {active && <motion.span layoutId="sidebar-active" transition={softSpring} className="absolute inset-0 rounded-sm bg-primary-soft" />}
              <item.icon className="relative h-5 w-5" aria-hidden />
              <span className="relative flex-1">{item.label}</span>
              {item.href === '/adjustments' && pending > 0 && (
                <span className="relative rounded-full bg-warning-soft px-2 text-xs font-bold tabular-nums text-warning-soft-fg" aria-label={`${pending} pendentes`}>
                  {pending}
                </span>
              )}
            </Link>
          )
        })}
        <Link
          href="/schedules"
          aria-current={isActive(pathname, '/schedules') ? 'page' : undefined}
          className={clsx(
            'relative flex h-11 items-center gap-3 rounded-sm px-3 text-sm font-medium transition-colors',
            isActive(pathname, '/schedules') ? 'text-primary-soft-fg' : 'text-muted hover:bg-surface-2 hover:text-fg',
          )}
        >
          {isActive(pathname, '/schedules') && <motion.span layoutId="sidebar-active" transition={softSpring} className="absolute inset-0 rounded-sm bg-primary-soft" />}
          <CalendarClock className="relative h-5 w-5" aria-hidden />
          <span className="relative">Jornadas</span>
        </Link>
        <Link
          href="/settings"
          aria-current={isActive(pathname, '/settings') ? 'page' : undefined}
          className={clsx(
            'relative flex h-11 items-center gap-3 rounded-sm px-3 text-sm font-medium transition-colors',
            isActive(pathname, '/settings') ? 'text-primary-soft-fg' : 'text-muted hover:bg-surface-2 hover:text-fg',
          )}
        >
          {isActive(pathname, '/settings') && <motion.span layoutId="sidebar-active" transition={softSpring} className="absolute inset-0 rounded-sm bg-primary-soft" />}
          <Smartphone className="relative h-5 w-5" aria-hidden />
          <span className="relative">App do funcionário</span>
        </Link>
        {platform && (
          <>
            <p className="px-3 pb-1 pt-5 text-xs font-semibold uppercase tracking-wide text-subtle">Plataforma</p>
            <Link
              href="/companies"
              aria-current={isActive(pathname, '/companies') ? 'page' : undefined}
              className={clsx(
                'relative flex h-11 items-center gap-3 rounded-sm px-3 text-sm font-medium transition-colors',
                isActive(pathname, '/companies') ? 'text-primary-soft-fg' : 'text-muted hover:bg-surface-2 hover:text-fg',
              )}
            >
              {isActive(pathname, '/companies') && <motion.span layoutId="sidebar-active" transition={softSpring} className="absolute inset-0 rounded-sm bg-primary-soft" />}
              <Building2 className="relative h-5 w-5" aria-hidden />
              <span className="relative">Empresas</span>
            </Link>
          </>
        )}
      </nav>
      <div className="flex items-center gap-1 border-t p-3">
        <button
          type="button"
          onClick={signOut}
          className="flex h-11 flex-1 items-center gap-3 rounded-sm px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg"
        >
          <LogOut className="h-5 w-5" aria-hidden />Sair
        </button>
        <ChangePasswordButton />
        <ThemeToggle />
      </div>
    </aside>
  )
}

function MobileTopBar() {
  const signOut = useSignOut()
  return (
    <header className="sticky top-0 z-nav flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between border-b bg-surface/90 px-4 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
      <Logo />
      <div className="-mr-2 flex items-center">
        <Link href="/settings" aria-label="App do funcionário" title="App do funcionário" className="inline-flex h-11 w-11 items-center justify-center rounded-sm text-muted hover:bg-surface-2 hover:text-fg">
          <Smartphone className="h-5 w-5" aria-hidden />
        </Link>
        <ChangePasswordButton />
        <ThemeToggle />
        <IconButton icon={LogOut} label="Sair" onClick={signOut} />
      </div>
    </header>
  )
}

function BottomNav({ pathname, pending }: { pathname: string; pending: number }) {
  return (
    <nav
      aria-label="Menu principal"
      className="fixed inset-x-0 bottom-0 z-nav border-t bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid h-nav grid-cols-5">
        {NAV.map(item => {
          const active = isActive(pathname, item.href)
          return (
            <li key={item.href} className="relative">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={clsx(
                  'flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors active:scale-[0.96] motion-reduce:active:scale-100',
                  active ? 'text-primary' : 'text-subtle',
                )}
              >
                {active && <motion.span layoutId="bottom-active" transition={softSpring} className="absolute top-0 h-[3px] w-10 rounded-b-full bg-primary" />}
                <span className="relative">
                  <item.icon className="h-6 w-6" aria-hidden />
                  {item.href === '/adjustments' && pending > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-danger px-1 text-center text-[10px] font-bold leading-[18px] text-danger-fg" aria-label={`${pending} pendentes`}>
                      {pending > 99 ? '99+' : pending}
                    </span>
                  )}
                </span>
                {item.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
