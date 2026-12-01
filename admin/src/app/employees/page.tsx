'use client'

import { useEffect, useState } from 'react'
import AppShell from '@/components/layout/AppShell'
import { apiFetch } from '@/lib/api'
import type { Employee } from '@/types'

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading,   setLoading]   = useState(true)
  const [search,    setSearch]    = useState('')
  const [showModal, setShowModal] = useState(false)

  useEffect(() => { load() }, [])

  async function load() {
    try {
      const data = await apiFetch<{ employees: Employee[] }>('/api/employees')
      setEmployees(data.employees)
    } catch {}
    setLoading(false)
  }

  const filtered = employees.filter(e =>
    e.name.toLowerCase().includes(search.toLowerCase()) ||
    e.department?.toLowerCase().includes(search.toLowerCase()) ||
    e.position?.toLowerCase().includes(search.toLowerCase())
  )

  const ROLE_LABEL = { employee: 'Funcionário', manager: 'Gestor', admin: 'Admin' }

  return (
    <AppShell>
      <div className="p-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Funcionários</h1>
            <p className="text-sm text-gray-500 mt-1">{employees.length} cadastrados</p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="bg-brand-600 hover:bg-brand-700 text-white font-semibold px-4 py-2 rounded-lg text-sm transition"
          >
            + Novo funcionário
          </button>
        </div>

        {/* Search */}
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Buscar por nome, cargo ou departamento..."
          className="w-full border border-gray-200 rounded-lg px-4 py-2.5 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-brand-500"
        />

        {/* Table */}
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left px-5 py-3 font-medium text-gray-500">Nome</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Cargo</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Departamento</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Perfil</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading && (
                <tr><td colSpan={6} className="text-center py-10 text-gray-400">Carregando...</td></tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr><td colSpan={6} className="text-center py-10 text-gray-400">Nenhum funcionário encontrado</td></tr>
              )}
              {filtered.map(emp => (
                <tr key={emp.id} className="hover:bg-gray-50 transition">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 font-bold text-sm flex items-center justify-center flex-shrink-0">
                        {emp.name.charAt(0)}
                      </div>
                      <span className="font-medium text-gray-900">{emp.name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-gray-600">{emp.position ?? '—'}</td>
                  <td className="px-5 py-3 text-gray-600">{emp.department ?? '—'}</td>
                  <td className="px-5 py-3">
                    <span className="bg-gray-100 text-gray-600 text-xs font-medium px-2 py-0.5 rounded-full">
                      {ROLE_LABEL[emp.role]}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${emp.is_active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {emp.is_active ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button className="text-xs text-brand-600 hover:underline font-medium">Editar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal novo funcionário */}
      {showModal && <NewEmployeeModal onClose={() => setShowModal(false)} onSaved={() => { setShowModal(false); load() }} />}
    </AppShell>
  )
}

function NewEmployeeModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form,    setForm]    = useState({ name: '', email: '', cpf: '', position: '', department: '', role: 'employee' as const })
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true); setError('')
    try {
      await apiFetch('/api/employees', { method: 'POST', body: JSON.stringify(form) })
      onSaved()
    } catch (err: any) {
      setError(err.message)
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold">Novo funcionário</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
        </div>

        {error && <div className="bg-red-50 text-red-700 text-sm rounded-lg px-4 py-2 mb-4">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-3">
          <Field label="Nome completo" required><input required className="input" value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))} /></Field>
          <Field label="E-mail" required><input required type="email" className="input" value={form.email} onChange={e => setForm(f => ({...f, email: e.target.value}))} /></Field>
          <Field label="CPF"><input className="input" value={form.cpf} onChange={e => setForm(f => ({...f, cpf: e.target.value.replace(/\D/g,'')})) } maxLength={11} placeholder="Apenas números" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cargo"><input className="input" value={form.position} onChange={e => setForm(f => ({...f, position: e.target.value}))} /></Field>
            <Field label="Departamento"><input className="input" value={form.department} onChange={e => setForm(f => ({...f, department: e.target.value}))} /></Field>
          </div>
          <Field label="Perfil">
            <select className="input" value={form.role} onChange={e => setForm(f => ({...f, role: e.target.value as any}))}>
              <option value="employee">Funcionário</option>
              <option value="manager">Gestor</option>
              <option value="admin">Administrador</option>
            </select>
          </Field>

          <p className="text-xs text-gray-400 pt-1">Um convite será enviado por e-mail para o funcionário criar sua senha.</p>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 border border-gray-200 rounded-lg py-2.5 text-sm font-medium hover:bg-gray-50 transition">Cancelar</button>
            <button type="submit" disabled={loading} className="flex-1 bg-brand-600 text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-brand-700 transition disabled:opacity-50">
              {loading ? 'Cadastrando...' : 'Cadastrar'}
            </button>
          </div>
        </form>
      </div>

      <style jsx>{`
        .input { width: 100%; border: 1px solid #e5e7eb; border-radius: 8px; padding: 8px 12px; font-size: 14px; outline: none; }
        .input:focus { ring: 2px solid #3b82f6; border-color: #3b82f6; }
      `}</style>
    </div>
  )
}

function Field({ label, children, required }: { label: string; children: React.ReactNode; required?: boolean }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1">{label}{required && ' *'}</label>
      {children}
    </div>
  )
}
