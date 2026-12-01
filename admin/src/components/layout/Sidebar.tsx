'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { clsx } from 'clsx'
import { supabase } from '@/lib/supabase'

const NAV = [
  { href: '/dashboard',   label: 'Dashboard',    icon: '📊' },
  { href: '/employees',   label: 'Funcionários',  icon: '👥' },
  { href: '/locations',   label: 'Locais & QR',   icon: '📍' },
  { href: '/adjustments', label: 'Ajustes',       icon: '✏️' },
  { href: '/reports',     label: 'Relatórios',    icon: '📋' },
]

export default function Sidebar() {
  const pathname = usePathname()
  const router   = useRouter()

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/auth')
  }

  return (
    <aside className="w-60 bg-white border-r border-gray-100 flex flex-col h-screen sticky top-0">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 py-5 border-b border-gray-100">
        <div className="w-8 h-8 bg-brand-600 rounded-lg flex items-center justify-center text-white text-sm font-bold">P</div>
        <span className="font-bold text-gray-900">Ponto Code</span>
        <span className="ml-auto text-xs bg-brand-50 text-brand-600 font-semibold px-2 py-0.5 rounded-full">Admin</span>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 px-3 space-y-1">
        {NAV.map(item => (
          <Link
            key={item.href}
            href={item.href}
            className={clsx(
              'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition',
              pathname.startsWith(item.href)
                ? 'bg-brand-50 text-brand-700'
                : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
            )}
          >
            <span className="text-base">{item.icon}</span>
            {item.label}
          </Link>
        ))}
      </nav>

      {/* Sign out */}
      <div className="p-3 border-t border-gray-100">
        <button
          onClick={handleSignOut}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-gray-500 hover:bg-gray-50 hover:text-red-600 transition"
        >
          <span>🚪</span>Sair
        </button>
      </div>
    </aside>
  )
}
