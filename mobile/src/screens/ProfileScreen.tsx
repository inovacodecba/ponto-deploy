import React, { useState } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity,
  Alert, ScrollView, ActivityIndicator,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '@/contexts/AuthContext'

const ROLE_LABELS = { employee: 'Funcionário', manager: 'Gestor', admin: 'Administrador' }

export default function ProfileScreen() {
  const { employee, signOut } = useAuth()
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    Alert.alert('Sair', 'Deseja encerrar a sessão?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair', style: 'destructive',
        onPress: async () => {
          setSigningOut(true)
          await signOut()
          setSigningOut(false)
        },
      },
    ])
  }

  if (!employee) return null

  const initials = employee.name
    .split(' ')
    .slice(0, 2)
    .map(n => n[0])
    .join('')
    .toUpperCase()

  return (
    <ScrollView style={s.container} contentContainerStyle={{ paddingBottom: 48 }}>
      {/* Avatar */}
      <View style={s.header}>
        <View style={s.avatar}>
          <Text style={s.avatarText}>{initials}</Text>
        </View>
        <Text style={s.name}>{employee.name}</Text>
        <View style={s.roleBadge}>
          <Text style={s.roleText}>{ROLE_LABELS[employee.role]}</Text>
        </View>
      </View>

      {/* Info */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Informações</Text>
        <InfoRow icon="briefcase-outline"  label="Cargo"       value={employee.position  ?? '—'} />
        <InfoRow icon="people-outline"     label="Departamento" value={employee.department ?? '—'} />
      </View>

      {/* Ações */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Conta</Text>

        <TouchableOpacity style={s.actionRow} activeOpacity={0.7}>
          <Ionicons name="document-text-outline" size={20} color="#6b7280" />
          <Text style={s.actionLabel}>Meu espelho de ponto</Text>
          <Ionicons name="chevron-forward" size={16} color="#d1d5db" />
        </TouchableOpacity>

        <TouchableOpacity style={s.actionRow} activeOpacity={0.7}>
          <Ionicons name="phone-portrait-outline" size={20} color="#6b7280" />
          <Text style={s.actionLabel}>Dispositivos autorizados</Text>
          <Ionicons name="chevron-forward" size={16} color="#d1d5db" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[s.actionRow, s.signOutRow]}
          onPress={handleSignOut}
          disabled={signingOut}
          activeOpacity={0.7}
        >
          {signingOut
            ? <ActivityIndicator color="#dc2626" size="small" />
            : <Ionicons name="log-out-outline" size={20} color="#dc2626" />
          }
          <Text style={s.signOutText}>Sair</Text>
        </TouchableOpacity>
      </View>

      <Text style={s.version}>Ponto Code v1.0.0</Text>
    </ScrollView>
  )
}

function InfoRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={s.infoRow}>
      <Ionicons name={icon as any} size={18} color="#9ca3af" style={{ width: 24 }} />
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoValue}>{value}</Text>
    </View>
  )
}

const s = StyleSheet.create({
  container:    { flex: 1, backgroundColor: '#f9fafb' },
  header:       { backgroundColor: '#fff', alignItems: 'center', paddingTop: 56, paddingBottom: 28, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  avatar:       { width: 80, height: 80, borderRadius: 40, backgroundColor: '#2563eb', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  avatarText:   { color: '#fff', fontSize: 28, fontWeight: '800' },
  name:         { fontSize: 20, fontWeight: '700', color: '#111827' },
  roleBadge:    { backgroundColor: '#eff6ff', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, marginTop: 6 },
  roleText:     { fontSize: 12, fontWeight: '600', color: '#2563eb' },
  section:      { backgroundColor: '#fff', margin: 16, borderRadius: 14, overflow: 'hidden' },
  sectionTitle: { fontSize: 11, fontWeight: '700', color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 0.5, padding: 14, paddingBottom: 8 },
  infoRow:      { flexDirection: 'row', alignItems: 'center', padding: 14, borderTopWidth: 1, borderTopColor: '#f9fafb', gap: 10 },
  infoLabel:    { flex: 1, fontSize: 14, color: '#6b7280' },
  infoValue:    { fontSize: 14, fontWeight: '600', color: '#111827' },
  actionRow:    { flexDirection: 'row', alignItems: 'center', padding: 14, borderTopWidth: 1, borderTopColor: '#f9fafb', gap: 12 },
  actionLabel:  { flex: 1, fontSize: 15, color: '#374151' },
  signOutRow:   { },
  signOutText:  { flex: 1, fontSize: 15, color: '#dc2626', fontWeight: '600' },
  version:      { textAlign: 'center', fontSize: 12, color: '#d1d5db', marginTop: 8 },
})
