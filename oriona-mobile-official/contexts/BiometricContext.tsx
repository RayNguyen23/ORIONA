import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { AppState, type AppStateStatus, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { useAuth } from './AuthContext';

const BIOMETRIC_ENABLED_KEY = '@oriona_biometric_enabled';

interface BiometricContextType {
  biometricEnabled: boolean;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  biometricAvailable: boolean;
}

const BiometricContext = createContext<BiometricContextType | undefined>(undefined);

export function BiometricProvider({ children }: { children: React.ReactNode }) {
  const { user, isGuest } = useAuth();
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [showLock, setShowLock] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const appState = useRef<AppStateStatus>(AppState.currentState);
  const cameFromBackground = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(BIOMETRIC_ENABLED_KEY).then((v) => {
      setBiometricEnabledState(v === '1');
    });
    LocalAuthentication.hasHardwareAsync()
      .then((has: boolean) => {
        if (has) return LocalAuthentication.isEnrolledAsync();
        return false;
      })
      .then(setBiometricAvailable);
  }, []);

  const setBiometricEnabled = async (enabled: boolean) => {
    await AsyncStorage.setItem(BIOMETRIC_ENABLED_KEY, enabled ? '1' : '0');
    setBiometricEnabledState(enabled);
  };

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (appState.current === 'background' && nextState === 'active') {
        cameFromBackground.current = true;
      }
      appState.current = nextState;
      if (nextState === 'background') {
        cameFromBackground.current = true;
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (AppState.currentState !== 'active') return;
    if (!user || isGuest || !biometricEnabled || !cameFromBackground.current) return;
    cameFromBackground.current = false;
    setShowLock(true);
  }, [user, isGuest, biometricEnabled]);

  const handleUnlock = async () => {
    try {
      const { success } = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Oriona',
        cancelLabel: 'Cancel',
      });
      if (success) setShowLock(false);
    } catch {
      setShowLock(false);
    }
  };

  const showLockScreen = showLock && user && !isGuest && biometricEnabled;

  return (
    <BiometricContext.Provider value={{ biometricEnabled, setBiometricEnabled, biometricAvailable }}>
      {children}
      {showLockScreen && (
        <LockOverlay onUnlock={handleUnlock} />
      )}
    </BiometricContext.Provider>
  );
}

function LockOverlay({ onUnlock }: { onUnlock: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const runAuth = async () => {
    setErr(null);
    try {
      const { success } = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Oriona',
        cancelLabel: 'Cancel',
      });
      if (success) onUnlock();
      else setErr('Authentication cancelled');
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Biometric unavailable');
    }
  };
  return (
    <View style={lockStyles.overlay}>
      <View style={lockStyles.box}>
        <Text style={lockStyles.title}>Unlock Oriona</Text>
        <Text style={lockStyles.subtitle}>Use Face ID or Touch ID to continue</Text>
        {err ? <Text style={lockStyles.error}>{err}</Text> : null}
        <TouchableOpacity style={lockStyles.button} onPress={runAuth} activeOpacity={0.8}>
          <Text style={lockStyles.buttonText}>Unlock</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const lockStyles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
  },
  box: {
    backgroundColor: '#1F1F1F',
    borderRadius: 24,
    padding: 32,
    width: '85%',
    maxWidth: 340,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#9CA3AF',
    marginBottom: 24,
    textAlign: 'center',
  },
  error: {
    fontSize: 12,
    color: '#EF4444',
    marginBottom: 12,
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#FF7A5A',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});

export function useBiometric() {
  const context = useContext(BiometricContext);
  if (context === undefined) {
    throw new Error('useBiometric must be used within a BiometricProvider');
  }
  return context;
}
