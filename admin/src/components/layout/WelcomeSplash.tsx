'use client'

import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { supabase } from '@/lib/supabase'

const KEY = 'pc:welcome'

/** Chamar logo após o login: guarda o primeiro nome para a tela de boas-vindas. */
export async function prepareWelcome() {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const { data } = await supabase.from('employees').select('name').eq('id', user.id).maybeSingle()
  const name = String(data?.name ?? user.user_metadata?.name ?? '').trim().split(' ')[0]
  sessionStorage.setItem(KEY, name || ' ')
}

/**
 * Tela cheia "Seja bem-vindo, Nome" depois do login. Fica até a tela principal estar
 * pronta (ready) e no mínimo ~1,8s, depois sobe e revela a plataforma.
 */
export function WelcomeSplash({ ready }: { ready: boolean }) {
  const [name, setName] = useState<string | null>(null)
  const [minDone, setMinDone] = useState(false)

  useEffect(() => {
    const n = sessionStorage.getItem(KEY)
    if (n === null) return
    sessionStorage.removeItem(KEY)
    setName(n.trim())
    const t = setTimeout(() => setMinDone(true), 1800)
    return () => clearTimeout(t)
  }, [])

  const show = name !== null && !(minDone && ready)

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="welcome"
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-primary px-6 text-primary-fg"
          initial={{ y: 0 }}
          exit={{ y: '-100%', transition: { duration: 0.7, ease: [0.7, 0, 0.25, 1] } }}
        >
          <Blobs />
          <motion.img
            src="/mascote/mascote-3.webp" alt="" aria-hidden
            initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, delay: 0.1, ease: [0.2, 0.8, 0.2, 1] }}
            className="pointer-events-none mb-6 h-44 w-auto drop-shadow-2xl sm:h-60"
          />
          <motion.p
            initial={{ opacity: 0, y: 24 }} animate={{ opacity: 0.85, y: 0 }}
            transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
            className="text-lg font-medium sm:text-xl"
          >
            Seja bem-vindo{name ? ',' : '!'}
          </motion.p>
          {name && (
            <motion.p
              initial={{ opacity: 0, y: 32 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.15, ease: [0.2, 0.8, 0.2, 1] }}
              className="mt-1 text-center text-5xl font-extrabold tracking-tight sm:text-7xl"
            >
              {name}
            </motion.p>
          )}

          {/* "carregando" discreto no rodapé */}
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}
            className="absolute bottom-[calc(3rem+env(safe-area-inset-bottom))] flex w-40 flex-col items-center gap-2"
          >
            <div className="h-1 w-full overflow-hidden rounded-full bg-primary-fg/20">
              <motion.div
                className="h-full w-1/3 rounded-full bg-primary-fg"
                animate={{ x: ['-100%', '300%'] }}
                transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
              />
            </div>
            <span className="text-xs opacity-75">Preparando tudo…</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Blobs() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <motion.div
        className="absolute -left-32 -top-32 h-96 w-96 rounded-[42%_58%_63%_37%/45%_40%_60%_55%] bg-primary-fg/10"
        animate={{ rotate: 360 }} transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
      />
      <motion.div
        className="absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-[58%_42%_37%_63%/55%_60%_40%_45%] bg-primary-fg/10"
        animate={{ rotate: -360 }} transition={{ duration: 26, repeat: Infinity, ease: 'linear' }}
      />
    </div>
  )
}
