import React, { useCallback, useEffect, useState } from 'react'
import {
  View, Text, ScrollView, StyleSheet,
  RefreshControl, TouchableOpacity,
} from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '@/contexts/AuthContext'
import { apiFetch } from '@/config/api'

interface PunchRecord {
  id:          string
  recorded_at: string
  punch_type:  string
  status:      string
  locations:   { name: string } | null
}

const PUNCH_LABELS: Record<string, { label: string; color: string; icon: string }> = {
  entry:       { label: 'Entrada',          color: '#16a34a', icon: 'log-in-outline' },
  exit:        { label: 'Saída',            color: '#dc2626', icon: 'log-out-outline' },
  break_start: { label: 'Início Intervalo', color: '#ca8a04', icon: 'pause-outline' },
  break_end:   { label: 'Fim Intervalo',    color: '#2563eb', icon: 'play-outline' },
  auto:        { label: 'Ponto',            color: '#6b7280', icon: 'time-outline' },
}

export default function HomeScreen() {
  const { employee } = useAuth()
  const [records,     setRecords]     = useState<PunchRecord[]>([])
  const [refreshing,  setRefreshing]  = useState(false)
  const [loading,     setLoading]     = useState(true)

  async function load() {
    try {
      const data = await apiFetch<{ records: PunchRecord[] }>('/api/time-records/today')
      setRecords(data.records)
    } catch {
      // silencioso no primeiro load
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useFocusEffect(useCallback(() => { load() }, []))

  const firstName = employee?.name.split(' ')[0] ?? ''
  const now = new Date()
  const greeting = now.getHours() < 12 ? 'Bom dia' : now.getHours() < 18 ? 'Boa tarde' : 'Boa noite'

  const lastRecord = records[records.length - 1]
  const nextAction = !lastRecord || lastRecord.punch_type === 'exit'
    ? 'Registrar entrada'
    : lastRecord.punch_type === 'entry' || lastRecord.punch_type === 'auto'
    ? 'Registrar saída'
    : 'Registrar ponto'

  return (
    <ScrollView
      style={s.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load() }} tintColor="#2563eb" />}
    >
      {/* Header */}
      <View style={s.header}>
        <View>
          <Text style={s.greeting}>{greeting}, {firstName} 👋</Text>
          <Text style={s.date}>
            {now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
          </Text>
        </View>
        <View style={s.avatar}>
          <Text style={s.avatarText}>{firstName.charAt(0).toUpperCase()}</Text>
        </View>
      </View>

      {/* Status card */}
      <View style={s.statusCard}>
        <Text style={s.statusLabel}>Próxima ação</Text>
        <Text style={s.statusAction}>{nextAction}</Text>
        <Text style={s.statusSub}>
          {records.length === 0
            ? 'Nenhuma batida registrada hoje'
            : `${records.length} batida${records.length > 1 ? 's' : ''} hoje`}
        </Text>
      </View>

      {/* Batidas do dia */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Batidas de hoje</Text>

        {!loading && records.length === 0 && (
          <View style={s.empty}>
            <Ionicons name="time-outline" size={40} color="#d1d5db" />
            <Text style={s.emptyText}>Nenhuma batida registrada</Text>
            <Text style={s.emptyHint}>Escaneie o QR Code do seu local de trabalho</Text>
          </View>
        )}

        {records.map((rec) => {
          const info = PUNCH_LABELS[rec.punch_type] ?? PUNCH_LABELS.auto
          const time = new Date(rec.recorded_at).toLocaleTimeString('pt-BR', {
            hour: '2-digit', minute: '2-digit',
          })
          return (
            <View key={rec.id} style={s.recordRow}>
              <View style={[s.recordDot, { backgroundColor: info.color + '20' }]}>
                <Ionicons name={info.icon as any} size={18} color={info.color} />
              </View>
              <View style={s.recordBody}>
                <Text style={s.recordLabel}>{info.label}</Text>
                <Text style={s.recordLocation}>{rec.locations?.name ?? '—'}</Text>
              </View>
              <View style={s.recordRight}>
                <Text style={[s.recordTime, { color: info.color }]}>{time}</Text>
                {rec.status === 'suspicious' && (
                  <Ionicons name="warning-outline" size={14} color="#ca8a04" style={{ marginTop: 2 }} />
                )}
              </View>
            </View>
          )
        })}
      </View>
    </ScrollView>
  )
}

const s = StyleSheet.create({
  container:    { flex: 1, backgroundColor: '#f9fafb' },
  header:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 24, paddingTop: 56, backgroundColor: '#fff' },
  greeting:     { fontSize: 20, fontWeight: '700', color: '#111827' },
  date:         { fontSize: 13, color: '#6b7280', marginTop: 2, textTransform: 'capitalize' },
  avatar:       { width: 44, height: 44, borderRadius: 22, backgroundColor: '#2563eb', justifyContent: 'center', alignItems: 'center' },
  avatarText:   { color: '#fff', fontWeight: '700', fontSize: 18 },
  statusCard:   { margin: 16, backgroundColor: '#2563eb', borderRadius: 16, padding: 20 },
  statusLabel:  { fontSize: 12, color: 'rgba(255,255,255,0.7)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  statusAction: { fontSize: 22, fontWeight: '800', color: '#fff', marginTop: 4 },
  statusSub:    { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 4 },
  section:      { margin: 16, marginTop: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#111827', marginBottom: 12 },
  empty:        { alignItems: 'center', paddingVertical: 32 },
  emptyText:    { fontSize: 15, color: '#6b7280', marginTop: 12, fontWeight: '500' },
  emptyHint:    { fontSize: 13, color: '#9ca3af', marginTop: 4, textAlign: 'center' },
  recordRow:    { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 8 },
  recordDot:    { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  recordBody:   { flex: 1 },
  recordLabel:  { fontSize: 14, fontWeight: '600', color: '#111827' },
  recordLocation: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  recordRight:  { alignItems: 'flex-end' },
  recordTime:   { fontSize: 16, fontWeight: '700' },
})
