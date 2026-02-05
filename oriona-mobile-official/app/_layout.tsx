import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFrameworkReady } from '@/hooks/useFrameworkReady';
import { AuthProvider } from '@/contexts/AuthContext';
import { BiometricProvider } from '@/contexts/BiometricContext';
import { DividendProvider } from '@/contexts/DividendContext';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { RealTimeProvider } from '@/contexts/RealTimeContext';

export default function RootLayout() {
  useFrameworkReady();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <AuthProvider>
      <BiometricProvider>
      <RealTimeProvider>
      <LanguageProvider>
        <DividendProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="auth/login" />
          <Stack.Screen name="auth/register" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="asset/[id]" />
          <Stack.Screen name="asset/[id]/trading" />
          <Stack.Screen name="transactions" />
          <Stack.Screen name="price-alerts" />
          <Stack.Screen name="+not-found" />
        </Stack>
        <StatusBar style="light" />
        </DividendProvider>
      </LanguageProvider>
      </RealTimeProvider>
      </BiometricProvider>
    </AuthProvider>
    </GestureHandlerRootView>
  );
}
