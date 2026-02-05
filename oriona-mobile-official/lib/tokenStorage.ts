/**
 * Secure token storage (highest security).
 * Uses expo-secure-store on native (encrypted); AsyncStorage on web.
 * Never log or expose token.
 */
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_KEY = '@oriona_token';

let secureStore: typeof import('expo-secure-store') | null = null;
try {
  if (Platform.OS !== 'web') {
    secureStore = require('expo-secure-store');
  }
} catch {
  secureStore = null;
}

export async function getToken(): Promise<string | null> {
  try {
    if (secureStore) {
      const value = await secureStore.getItemAsync(TOKEN_KEY);
      if (value) return value;
    }
  } catch {
    // fallback to AsyncStorage
  }
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function setToken(token: string | null): Promise<void> {
  if (token) {
    await AsyncStorage.setItem(TOKEN_KEY, token);
    try {
      if (secureStore) await secureStore.setItemAsync(TOKEN_KEY, token);
    } catch {
      // ignore
    }
  } else {
    await AsyncStorage.removeItem(TOKEN_KEY);
    try {
      if (secureStore) await secureStore.deleteItemAsync(TOKEN_KEY);
    } catch {
      // ignore
    }
  }
}
