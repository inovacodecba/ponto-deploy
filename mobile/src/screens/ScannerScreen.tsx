import React, { useState, useEffect, useRef, useCallback } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity,
  Alert, ActivityIndicator, Vibration,
} from 'react-native'
import { CameraView, Camera } from 'expo-camera'
import * as Location from 'expo-location'
import * as Device from 'expo-device'
import { useNavigation, useFocusEffect, useIsFocused } from '@react-navigation/native'
import { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { Ionicons } from '@expo/vector-icons'
import { apiFetch } from '@/config/api'
import type { RootStackParams, PunchResult } from '@/navigation/RootNavigator'

type Nav = NativeStackNavigationProp<RootStackParams, 'Main'>

interface QrPayload {
  locationId: string
  companyId:  string
  token:      string
  type:       'static' | 'dynamic'
}

export default function ScannerScreen() {
  const nav = useNavigation<Nav>()
  const [hasPerm,   setHasPerm]   = useState<boolean | null>(null)
  const [scanning,  setScanning]  = useState(true)
  const [loading,   setLoading]   = useState(false)
  const lastScan    = useRef<string>('')
  const isFocused   = useIsFocused()

  // Ao voltar para esta tela (ex.: depois da confirmação), o leitor fica pronto de novo
  useFocusEffect(useCallback(() => {
    lastScan.current = ''
    setScanning(true)
    setLoading(false)
  }, []))

  useEffect(() => {
    Camera.requestCameraPermissionsAsync().then(({ status }) => {
      setHasPerm(status === 'granted')
    })
  }, [])

  async function handleBarcode({ data }: { data: string }) {
    if (!scanning || loading || data === lastScan.current) return
    lastScan.current = data
    setScanning(false)
    setLoading(true)

    try {
      // 1. Parse do conteúdo do QR
      const payload: QrPayload = JSON.parse(data)
      if (!payload.locationId || !payload.token) throw new Error('QR Code inválido')

      // 2. Pede permissão e captura GPS
      const { status } = await Location.requestForegroundPermissionsAsync()
      let gps: { latitude: number; longitude: number; accuracy: number } | undefined

      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
        gps = {
          latitude:  loc.coords.latitude,
          longitude: loc.coords.longitude,
          accuracy:  loc.coords.accuracy ?? 100,
        }
      }

      // 3. Monta o device ID (combinação de identificadores do dispositivo)
      const deviceId = `${Device.osName}-${Device.modelName}-${Device.osBuildId}`.replace(/\s/g, '_')

      // 4. Envia para a API
      Vibration.vibrate(100)
      const result = await apiFetch<PunchResult>('/api/time-records/punch', {
        method: 'POST',
        body: JSON.stringify({
          qrToken:    payload.token,
          locationId: payload.locationId,
          deviceId,
          deviceOs:   Device.osName === 'iOS' ? 'ios' : 'android',
          appVersion: '1.0.0',
          gps,
        }),
      })

      Vibration.vibrate([0, 100, 50, 100])
      setLoading(false)
      nav.navigate('Confirm', { result })
    } catch (err: any) {
      Alert.alert(
        'Erro ao registrar ponto',
        err.message ?? 'Tente novamente',
        [{ text: 'OK', onPress: () => { setScanning(true); setLoading(false) } }]
      )
    }
  }

  if (hasPerm === null) {
    return <View style={s.center}><ActivityIndicator color="#2563eb" /></View>
  }

  if (!hasPerm) {
    return (
      <View style={s.center}>
        <Ionicons name="camera-outline" size={48} color="#9ca3af" />
        <Text style={s.permText}>Permissão de câmera negada</Text>
        <Text style={s.permHint}>Vá em Configurações do celular e libere a câmera para o app Ponto Code.</Text>
      </View>
    )
  }

  return (
    <View style={s.container}>
      {isFocused && (
        <CameraView
          style={StyleSheet.absoluteFill}
          onBarcodeScanned={scanning && !loading ? handleBarcode : undefined}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        />
      )}

      {/* Overlay escuro nas bordas */}
      <View style={s.overlay}>
        <View style={s.topOverlay} />
        <View style={s.middleRow}>
          <View style={s.sideOverlay} />
          <View style={s.scanArea}>
            {/* Cantos do scanner */}
            <View style={[s.corner, s.topLeft]} />
            <View style={[s.corner, s.topRight]} />
            <View style={[s.corner, s.bottomLeft]} />
            <View style={[s.corner, s.bottomRight]} />
            {loading && (
              <View style={s.loadingOverlay}>
                <ActivityIndicator color="#fff" size="large" />
                <Text style={s.loadingText}>Registrando ponto...</Text>
              </View>
            )}
          </View>
          <View style={s.sideOverlay} />
        </View>
        <View style={s.bottomOverlay}>
          <Text style={s.hint}>Aponte para o QR Code do seu local de trabalho</Text>
        </View>
      </View>
    </View>
  )
}

const SCAN_SIZE = 260
const CORNER    = 20
const BORDER    = 3

const s = StyleSheet.create({
  container:    { flex: 1, backgroundColor: '#000' },
  center:       { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32, backgroundColor: '#f9fafb' },
  permText:     { fontSize: 16, fontWeight: '600', color: '#374151', marginTop: 16 },
  permHint:     { fontSize: 14, color: '#6b7280', textAlign: 'center', marginTop: 8, lineHeight: 20 },
  overlay:      { flex: 1 },
  topOverlay:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  middleRow:    { flexDirection: 'row', height: SCAN_SIZE },
  sideOverlay:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  bottomOverlay:{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'flex-start', paddingTop: 24 },
  scanArea:     { width: SCAN_SIZE, height: SCAN_SIZE, position: 'relative' },
  hint:         { color: 'rgba(255,255,255,0.8)', fontSize: 14, textAlign: 'center', paddingHorizontal: 32 },
  corner:       { position: 'absolute', width: CORNER, height: CORNER, borderColor: '#fff' },
  topLeft:      { top: 0, left: 0, borderTopWidth: BORDER, borderLeftWidth: BORDER },
  topRight:     { top: 0, right: 0, borderTopWidth: BORDER, borderRightWidth: BORDER },
  bottomLeft:   { bottom: 0, left: 0, borderBottomWidth: BORDER, borderLeftWidth: BORDER },
  bottomRight:  { bottom: 0, right: 0, borderBottomWidth: BORDER, borderRightWidth: BORDER },
  loadingOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', borderRadius: 4 },
  loadingText:  { color: '#fff', marginTop: 12, fontWeight: '600' },
})
