import { createContext, useContext, useEffect, useState, useRef } from 'react';
import { AppState, type AppStateStatus, DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth as apiAuth, profile as apiProfile, setToken, UNAUTHORIZED_EVENT } from '@/lib/api';
import type { Profile } from '@/types/database';

type OrionaUser = { id: string; uuid?: string; email: string; balance: number; role: string; created_at: string };

export type SignInResult = { needs2FA: true; challengeToken: string } | void;

export type SignUpResult = { data?: { token?: string; user?: unknown; recoveryKey?: string } };

interface AuthContextType {
  session: { user: OrionaUser } | null;
  user: OrionaUser | null;
  profile: Profile | null;
  loading: boolean;
  isGuest: boolean;
  signUp: (email: string, password: string) => Promise<SignUpResult>;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signInWithRecoveryKey: (recoveryKey: string) => Promise<void>;
  complete2FALogin: (challengeToken: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
  continueAsGuest: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  requireAuth: (action: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const GUEST_STORAGE_KEY = '@oriona_guest_id';

const createGuestProfile = (guestId: string): Profile => ({
  id: guestId,
  email: 'guest@demo.oriona',
  wallet_balance: 12.43,
  total_yield_rate: 0.0012,
  xp: 250,
  level: 3,
  rank_percentile: 68,
  todays_earnings: 0.87,
  yesterdays_earnings: 0.74,
  earnings_sparkline: [0.5, 0.6, 0.55, 0.7, 0.8, 0.87],
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
});

function orionaProfileToApp(p: {
  id: number | string;
  email: string;
  wallet_balance: number;
  wallet_address?: string | null;
  total_yield_rate: number;
  xp: number;
  level: number;
  rank_percentile: number;
  todays_earnings: number;
  yesterdays_earnings: number;
  earnings_sparkline: number[];
  created_at: string;
  updated_at: string;
}): Profile {
  return {
    id: String(p.id),
    email: p.email,
    wallet_balance: p.wallet_balance,
    wallet_address: p.wallet_address ?? null,
    total_yield_rate: p.total_yield_rate,
    xp: p.xp,
    level: p.level,
    rank_percentile: p.rank_percentile,
    todays_earnings: p.todays_earnings,
    yesterdays_earnings: p.yesterdays_earnings,
    earnings_sparkline: p.earnings_sparkline ?? [],
    created_at: p.created_at,
    updated_at: p.updated_at,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<{ user: OrionaUser } | null>(null);
  const [user, setUser] = useState<OrionaUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);

  const fetchProfile = async () => {
    try {
      const data = await apiProfile.get();
      setProfile(orionaProfileToApp(data));
    } catch {
      setProfile(null);
    }
  };

  const loadSession = async () => {
    try {
      const me = await apiAuth.me();
      const u = me.user;
      if (u) {
        const orionaUser: OrionaUser = {
          id: String(u.id),
          uuid: u.uuid,
          email: u.email,
          balance: u.balance,
          role: u.role,
          created_at: u.created_at,
        };
        setUser(orionaUser);
        setSession({ user: orionaUser });
        setIsGuest(false);
        await fetchProfile();
        return;
      }
    } catch {
      setSession(null);
      setUser(null);
      setProfile(null);
    }
    const guestId = await AsyncStorage.getItem(GUEST_STORAGE_KEY);
    if (guestId) {
      setIsGuest(true);
      setProfile(createGuestProfile(guestId));
    }
  };

  useEffect(() => {
    const init = async () => {
      await loadSession();
      setLoading(false);
    };
    init();
  }, []);

  // When app comes to foreground (e.g. user returns from payment page), refresh profile so balance is up to date
  const appState = useRef<AppStateStatus>(AppState.currentState);
  const refreshProfileRef = useRef<(() => Promise<void>) | null>(null);

  const signUp = async (email: string, password: string): Promise<SignUpResult> => {
    const res = await apiAuth.register(email, password);
    const token = res.data?.token;
    const u = res.data?.user as { id: number; uuid?: string; email: string; balance: number; role: string; created_at: string } | undefined;
    if (!token || !u) throw new Error('Invalid response');
    await setToken(token);
    await AsyncStorage.removeItem(GUEST_STORAGE_KEY);
    const orionaUser: OrionaUser = { id: String(u.id), uuid: u.uuid, email: u.email, balance: u.balance, role: u.role, created_at: u.created_at };
    setUser(orionaUser);
    setSession({ user: orionaUser });
    setIsGuest(false);
    await fetchProfile();
    return res;
  };

  const signInWithRecoveryKey = async (recoveryKey: string) => {
    const res = await apiAuth.loginWithRecoveryKey(recoveryKey);
    const token = res.token ?? res.data?.token;
    const u = res.data?.user as { id: number; uuid?: string; email: string; balance: number; role: string; created_at: string } | undefined;
    if (!token || !u) throw new Error((res as { error?: string }).error || 'Invalid recovery key');
    await setToken(token);
    await AsyncStorage.removeItem(GUEST_STORAGE_KEY);
    const orionaUser: OrionaUser = { id: String(u.id), uuid: u.uuid, email: u.email, balance: u.balance, role: u.role, created_at: u.created_at };
    setUser(orionaUser);
    setSession({ user: orionaUser });
    setIsGuest(false);
    await fetchProfile();
  };

  const signIn = async (email: string, password: string): Promise<SignInResult> => {
    const res = await apiAuth.login(email, password);
    if (res.needs2FA && res.challengeToken) {
      return { needs2FA: true, challengeToken: res.challengeToken };
    }
    const token = res.token ?? res.data?.token;
    const u = res.data?.user as { id: number; uuid?: string; email: string; balance: number; role: string; created_at: string } | undefined;
    if (!token || !u) throw new Error((res as { error?: string }).error || 'Invalid response');
    await setToken(token);
    await AsyncStorage.removeItem(GUEST_STORAGE_KEY);
    const orionaUser: OrionaUser = { id: String(u.id), uuid: u.uuid, email: u.email, balance: u.balance, role: u.role, created_at: u.created_at };
    setUser(orionaUser);
    setSession({ user: orionaUser });
    setIsGuest(false);
    await fetchProfile();
  };

  const complete2FALogin = async (challengeToken: string, code: string) => {
    const res = await apiAuth.verify2FALogin(challengeToken, code);
    const token = res.token ?? res.data?.token;
    const u = res.data?.user as { id: number; uuid?: string; email: string; balance: number; role: string; created_at: string } | undefined;
    if (!token || !u) throw new Error('Invalid 2FA response');
    await setToken(token);
    await AsyncStorage.removeItem(GUEST_STORAGE_KEY);
    const orionaUser: OrionaUser = { id: String(u.id), uuid: u.uuid, email: u.email, balance: u.balance, role: u.role, created_at: u.created_at };
    setUser(orionaUser);
    setSession({ user: orionaUser });
    setIsGuest(false);
    await fetchProfile();
  };

  const signOut = async () => {
    await setToken(null);
    setSession(null);
    setUser(null);
    setProfile(null);
    setIsGuest(false);
    await AsyncStorage.removeItem(GUEST_STORAGE_KEY);
  };

  const continueAsGuest = async () => {
    const guestId = `guest_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    await AsyncStorage.setItem(GUEST_STORAGE_KEY, guestId);
    setIsGuest(true);
    setSession(null);
    setUser(null);
    setProfile(createGuestProfile(guestId));
  };

  const refreshProfile = async () => {
    if (user && !isGuest) {
      try {
        const me = await apiAuth.me();
        const u = me.user;
        if (u) {
          setUser({
            id: String(u.id),
            uuid: u.uuid,
            email: u.email,
            balance: u.balance ?? 0,
            role: u.role,
            created_at: u.created_at,
          });
          setSession({ user: { id: String(u.id), uuid: u.uuid, email: u.email, balance: u.balance ?? 0, role: u.role, created_at: u.created_at } });
        }
        await fetchProfile();
      } catch {
        await fetchProfile();
      }
    } else if (isGuest && profile) {
      setProfile(createGuestProfile(profile.id));
    }
  };

  // Keep ref updated so AppState callback can call it (ref is declared above refreshProfile)
  refreshProfileRef.current = refreshProfile;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (appState.current === 'background' && nextState === 'active') {
        const fn = refreshProfileRef.current;
        if (typeof fn === 'function') fn();
      }
      appState.current = nextState;
    });
    return () => sub.remove();
  }, []);

  // Global 401: any API response 401 clears token and emits; sign out here
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(UNAUTHORIZED_EVENT, () => {
      setSession(null);
      setUser(null);
      setProfile(null);
      setIsGuest(false);
    });
    return () => sub.remove();
  }, []);

  const requireAuth = (action: string): boolean => !isGuest;

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        isGuest,
        signUp,
        signIn,
        signInWithRecoveryKey,
        complete2FALogin,
        signOut,
        continueAsGuest,
        refreshProfile,
        requireAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
