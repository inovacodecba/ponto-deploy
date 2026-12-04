import React, { useState, useEffect } from 'react'
import {
  View, Text, StyleSheet, FlatList,
  TouchableOpacity, ActivityIndicator,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { apiFetch } from '@/config/api'

interface PunchRecord {
  id: string
  recorded_at: string
  punch_type:  string
  status:      string
  record_hash: string
  locations:   { name: string } | null
}

interface DayGroup {
  date:    string
  records: PunchRecord[]
}

const PUNCH_LABELS: Record<string, { label: string; color: string }> = {
  entry:       { label: 'Entrada',          color: '#16a34a' },
  exit:        { label: 'Saída',            color: '#dc2626' },
  break_start: { label: 'Início Intervalo', color: '#ca8a04' },
  break_end:   { label: 'Fim Intervalo',    color: '#2563eb' },
  auto:        { label: 'Ponto',            color: '#6b7280' },
}

export default function HistoryScreen() {
  const [month,   setMonth]   = useState(new Date().toISOString().slice(0, 7))
  const [groups,  setGroups]  = useState<DayGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState<{ total_worked_hours: number; balance_label: string } | null>(null)

  useEffect(() => { load() }, [month])

  async function load() {
    setLoading(true)
    try {
      const data = await apiFetch<{ records: PunchRecord[] }>(`/api/time-records/history?month=${month}`)
      setGroups(groupByDay(data.records))
    } catch {
      setGroups([])
    }
    try {
      const rep = await apiFetch<any>(`/api/reports/mirror?month=${month}`)
      setSummary(rep.summary)
    } catch {
      setSummary(null)
    }
    setLoading(false)
  }

  function changeMonth(dir: 1 | -1) {
    const [y, m] = month.split('-').map(Number)
    const d = new Date(y, m - 1 + dir, 1)
    setMonth(d.toISOString().slice(0, 7))
  }

  const monthLabel = new Date(month + '-02').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

  return (
    <View style={s.container}>
      {/* Month picker */}
      <View style={s.monthBar}>
        <TouchableOpacity onPress={() => changeMonth(-1)} style={s.monthBtn}>
          <Ionicons name="chevron-back" size={22} color="#2563eb" />
        </TouchableOpacity>
        <Text style={s.monthLabel}>{monthLabel}</Text>
        <TouchableOpacity onPress={() => changeMonth(1)} style={s.monthBtn}>
          <Ionicons name="chevron-forward" size={22} color="#2563eb" />
        </TouchableOpacity>
      </View>

      {/* Summary */}
      {summary && (
        <View style={s.summaryCard}>
          <View style={s.summaryItem}>
            <Text style={s.summaryValue}>{summary.total_worked_hours}h</Text>
            <Text style={s.summaryLabel}>Trabalhadas</Text>
          </View>
          <View style={s.summaryDivider} />
          <View style={s.summaryItem}>
            <Text style={[s.summaryValue, { color: summary.balance_label.startsWith('+') ? '#16a34a' : '#dc2626' }]}>
              {summary.balance_label}
            </Text>
            <Text style={s.summaryLabel}>Saldo</Text>
          </View>
        </View>
      )}

      {loading ? (
        <View style={s.center}><ActivityIndicator color="#2563eb" /></View>
      ) : (
        <FlatList
          data={groups}
          keyExtractor={g => g.date}
          contentContainerStyle={s.list}
          ListEmptyComponent={
            <View style={s.empty}>
              <Ionicons name="calendar-outline" size={40} color="#d1d5db" />
              <Text style={s.emptyText}>Nenhuma batida neste mês</Text>
            </View>
          }
          renderItem={({ item: group }) => (
            <View style={s.dayGroup}>
              <Text style={s.dayHeader}>
                {new Date(group.date + 'T12:00:00').toLocaleDateString('pt-BR', {
                  weekday: 'short', day: 'numeric', month: 'short',
                })}
              </Text>
              {group.records.map(rec => {
                const info = PUNCH_LABELS[rec.punch_type] ?? PUNCH_LABELS.auto
                const time = new Date(rec.recorded_at).toLocaleTimeString('pt-BR', {
                  hour: '2-digit', minute: '2-digit',
                })
                return (
                  <View key={rec.id} style={s.recRow}>
                    <View style={[s.dot, { backgroundColor: info.color }]} />
                    <Text style={s.recLabel}>{info.label}</Text>
                    <Text style={s.recLoc}>{rec.locations?.name ?? '—'}</Text>
                    <Text style={[s.recTime, { color: info.color }]}>{time}</Text>
                    {rec.status === 'suspicious' && (
                      <Ionicons name="warning-outline" size={14} color="#ca8a04" style={{ marginLeft: 4 }} />
                    )}
                  </View>
                )
              })}
            </View>
          )}
        />
      )}
    </View>
  )
}

function groupByDay(records: PunchRecord[]): DayGroup[] {
  const map = new Map<string, PunchRecord[]>()
  for (const r of records) {
    const day = r.recorded_at.slice(0, 10)
    if (!map.has(day)) map.set(day, [])
    map.get(day)!.push(r)
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, records]) => ({ date, records }))
}

const s = StyleSheet.create({
  container:      { flex: 1, backgroundColor: '#f9fafb' },
  monthBar:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 52, paddingBottom: 12 },
  monthBtn:       { padding: 8 },
  monthLabel:     { fontSize: 16, fontWeight: '700', color: '#111827', textTransform: 'capitalize' },
  summaryCard:    { flexDirection: 'row', backgroundColor: '#eff6ff', margin: 16, borderRadius: 14, padding: 16, justifyContent: 'space-around', alignItems: 'center' },
  summaryItem:    { alignItems: 'center' },
  summaryValue:   { fontSize: 22, fontWeight: '800', color: '#2563eb' },
  summaryLabel:   { fontSize: 12, color: '#6b7280', marginTop: 2 },
  summaryDivider: { width: 1, height: 36, backgroundColor: '#bfdbfe' },
  center:         { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list:           { padding: 16, paddingTop: 0 },
  empty:          { alignItems: 'center', paddingVertical: 48 },
  emptyText:      { fontSize: 15, color: '#6b7280', marginTop: 12 },
  dayGroup:       { marginBottom: 16, backgroundColor: '#fff', borderRadius: 12, overflow: 'hidden' },
  dayHeader:      { fontSize: 12, fontWeight: '700', color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.5, padding: 12, paddingBottom: 8, backgroundColor: '#f9fafb', borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  recRow:         { flexDirection: 'row', alignItems: 'center', padding: 12, borderBottomWidth: 1, borderBottomColor: '#f9fafb', gap: 8 },
  dot:            { width: 8, height: 8, borderRadius: 4 },
  recLabel:       { fontSize: 14, fontWeight: '600', color: '#111827', width: 120 },
  recLoc:         { flex: 1, fontSize: 12, color: '#6b7280' },
  recTime:        { fontSize: 14, fontWeight: '700' },
})
