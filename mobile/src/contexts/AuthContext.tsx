import React, { createContext, useContext, useEffect, useState } from 'react'
import { Session } from '@supabase/supabase-js'
import { supabase } from '@/config/supabase'

interface Employee {
  id: string
  name: string
  role: 'employee' | 'manager' | 'admin'
  department?: string
  position?: string
  company_id: string
}

interface AuthContextValue {
  session:   Session | null
  employee:  Employee | null
  loading:   boolean
  signIn:    (email: string, password: string) => Promise<void>
  signOut:   () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session,  setSession]  = useState<Session | null>(null)
  const [employee, setEmployee] = useState<Employee | null>(null)
  const [loading,  setLoading]  = useState(true)

  useEffect(() => {
    // Restaura sessão salva no SecureStore
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      if (session) loadEmployee(session.user.id)
      else setLoading(false)
    })

    // Escuta mudanças de auth (login, logout, refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      if (session) loadEmployee(session.user.id)
      else { setEmployee(null); setLoading(false) }
    })

    return () => subscription.unsubscribe()
  }, [])

  async function loadEmployee(userId: string) {
    const { data } = await supabase
      .from('employees')
      .select('id, name, role, department, position, company_id')
      .eq('id', userId)
      .single()

    setEmployee(data as Employee)
    setLoading(false)
  }

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw new Error(error.message)
  }

  async function signOut() {
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider value={{ session, employee, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}
