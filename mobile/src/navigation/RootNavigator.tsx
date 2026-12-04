import React from 'react'
import { NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { Ionicons } from '@expo/vector-icons'
import { ActivityIndicator, View } from 'react-native'

import { useAuth } from '@/contexts/AuthContext'
import LoginScreen      from '@/screens/LoginScreen'
import HomeScreen       from '@/screens/HomeScreen'
import ScannerScreen    from '@/screens/ScannerScreen'
import HistoryScreen    from '@/screens/HistoryScreen'
import ProfileScreen    from '@/screens/ProfileScreen'
import ConfirmScreen    from '@/screens/ConfirmScreen'

export type RootStackParams = {
  Main:    undefined
  Confirm: { result: PunchResult }
}

export type TabParams = {
  Home:    undefined
  Scanner: undefined
  History: undefined
  Profile: undefined
}

export interface PunchResult {
  success:      boolean
  locationName: string
  recordedAt:   string
  protocol:     string
  status:       'valid' | 'suspicious' | 'rejected'
  message:      string
}

const Stack = createNativeStackNavigator<RootStackParams>()
const Tab   = createBottomTabNavigator<TabParams>()

function MainTabs() {
  return (
    <Tab.Navigator
      initialRouteName="Scanner"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor:   '#2563eb',
        tabBarInactiveTintColor: '#9ca3af',
        tabBarStyle: { paddingBottom: 4, height: 60 },
        tabBarIcon: ({ color, size, focused }) => {
          const icons: Record<string, { active: string; inactive: string }> = {
            Home:    { active: 'home',          inactive: 'home-outline' },
            Scanner: { active: 'qr-code',       inactive: 'qr-code-outline' },
            History: { active: 'time',          inactive: 'time-outline' },
            Profile: { active: 'person-circle', inactive: 'person-circle-outline' },
          }
          const icon = icons[route.name]
          return (
            <Ionicons
              name={(focused ? icon.active : icon.inactive) as any}
              size={size}
              color={color}
            />
          )
        },
      })}
    >
      <Tab.Screen name="Scanner" component={ScannerScreen} options={{ title: 'Bater Ponto' }} />
      <Tab.Screen name="Home"    component={HomeScreen}    options={{ title: 'Hoje' }} />
      <Tab.Screen name="History" component={HistoryScreen} options={{ title: 'Histórico' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: 'Perfil' }} />
    </Tab.Navigator>
  )
}

export default function RootNavigator() {
  const { session, loading } = useAuth()

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    )
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {session ? (
          <>
            <Stack.Screen name="Main"    component={MainTabs} />
            <Stack.Screen name="Confirm" component={ConfirmScreen}
              options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
            />
          </>
        ) : (
          <Stack.Screen name="Main" component={LoginScreen} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  )
}
