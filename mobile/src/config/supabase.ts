import { createClient } from '@supabase/supabase-js'
import * as SecureStore from 'expo-secure-store'

const SUPABASE_URL  = 'https://geonanqsxakngdfdnxer.supabase.co'
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdlb25hbnFzeGFrbmdkZmRueGVyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMDIxODIsImV4cCI6MjExMTY3ODE4Mn0.bnPa855-ixfSw9WHvid0rUYCaupPIogbSDiM2xZv06I'

// Adapter para armazenar o token JWT de forma segura no dispositivo
const ExpoSecureStoreAdapter = {
  getItem:    (key: string) => SecureStore.getItemAsync(key),
  setItem:    (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON, {
  auth: {
    storage:          ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession:   true,
    detectSessionInUrl: false,
  },
})
