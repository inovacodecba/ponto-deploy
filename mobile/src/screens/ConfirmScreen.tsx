import React, { useEffect } from 'react'
import { View, Text, StyleSheet, TouchableOpacity, Vibration } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native'
import type { RootStackParams } from '@/navigation/RootNavigator'

type Route = RouteProp<RootStackParams, 'Confirm'>

export default function ConfirmScreen() {
  const nav   = useNavigation()
  const route = useRoute<Route>()
  const { result } = route.params

  const isOk         = result.success
  const isSuspicious = result.status === 'suspicious'

  useEffect(() => {
    if (isOk) Vibration.vibrate([0, 80, 40, 80])
    else      Vibration.vibrate(400)
  }, [])

  const time = result.recordedAt
    ? new Date(result.recordedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : ''

  const date = result.recordedAt
    ? new Date(result.recordedAt).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
    : ''

  return (
    <View style={s.container}>
      <View style={s.card}>
        {/* Ícone */}
        <View style={[s.iconCircle, isOk ? s.iconOk : s.iconErr]}>
          <Ionicons
            name={isOk ? (isSuspicious ? 'warning' : 'checkmark-circle') : 'close-circle'}
            size={56}
            color={isOk ? (isSuspicious ? '#ca8a04' : '#16a34a') : '#dc2626'}
          />
        </View>

        <Text style={s.title}>
          {!isOk            ? 'Ponto não registrado'
           : isSuspicious   ? 'Ponto registrado com aviso'
           :                  'Ponto registrado!'}
        </Text>

        <Text style={s.message}>{result.message}</Text>

        {isOk && (
          <>
            <View style={s.divider} />

            <View style={s.infoRow}>
              <Ionicons name="time-outline" size={18} color="#6b7280" />
              <Text style={s.infoLabel}>Horário oficial</Text>
              <Text style={s.infoValue}>{time}</Text>
            </View>

            <View style={s.infoRow}>
              <Ionicons name="calendar-outline" size={18} color="#6b7280" />
              <Text style={s.infoLabel}>Data</Text>
              <Text style={s.infoValue} numberOfLines={1} style={[s.infoValue, { textTransform: 'capitalize' }]}>{date}</Text>
            </View>

            <View style={s.infoRow}>
              <Ionicons name="location-outline" size={18} color="#6b7280" />
              <Text style={s.infoLabel}>Local</Text>
              <Text style={s.infoValue}>{result.locationName}</Text>
            </View>

            <View style={s.infoRow}>
              <Ionicons name="shield-checkmark-outline" size={18} color="#6b7280" />
              <Text style={s.infoLabel}>Protocolo</Text>
              <Text style={[s.infoValue, s.protocol]}>#{result.protocol}</Text>
            </View>

            {isSuspicious && (
              <View style={s.warnBox}>
                <Ionicons name="warning-outline" size={16} color="#92400e" />
                <Text style={s.warnText}>
                  GPS suspeito detectado. O registro foi salvo, mas seu gestor foi notificado.
                </Text>
              </View>
            )}
          </>
        )}

        <TouchableOpacity style={s.btn} onPress={() => nav.goBack()} activeOpacity={0.85}>
          <Text style={s.btnText}>Fechar</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  container:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  card:        { backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 28, paddingBottom: 48, alignItems: 'center' },
  iconCircle:  { width: 100, height: 100, borderRadius: 50, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  iconOk:      { backgroundColor: '#f0fdf4' },
  iconErr:     { backgroundColor: '#fef2f2' },
  title:       { fontSize: 22, fontWeight: '800', color: '#111827', textAlign: 'center', marginBottom: 8 },
  message:     { fontSize: 14, color: '#6b7280', textAlign: 'center', lineHeight: 20 },
  divider:     { width: '100%', height: 1, backgroundColor: '#f3f4f6', marginVertical: 20 },
  infoRow:     { flexDirection: 'row', alignItems: 'center', width: '100%', marginBottom: 12, gap: 8 },
  infoLabel:   { flex: 1, fontSize: 13, color: '#6b7280' },
  infoValue:   { fontSize: 14, fontWeight: '600', color: '#111827' },
  protocol:    { fontFamily: 'monospace', letterSpacing: 1 },
  warnBox:     { flexDirection: 'row', backgroundColor: '#fef3c7', borderRadius: 10, padding: 12, gap: 8, marginTop: 8, width: '100%' },
  warnText:    { flex: 1, fontSize: 13, color: '#92400e', lineHeight: 18 },
  btn:         { backgroundColor: '#2563eb', borderRadius: 12, padding: 16, width: '100%', alignItems: 'center', marginTop: 20 },
  btnText:     { color: '#fff', fontWeight: '700', fontSize: 16 },
})
