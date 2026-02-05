import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { getApiBaseUrl, getToken } from '@/lib/api';
import { useAuth } from './AuthContext';

export interface PricePoint {
  price: number;
  timestamp: number;
}

export interface WalletUpdatePayload {
  secGain: number;
  timestamp: number;
}

export interface BalanceUpdatePayload {
  balance: number;
}

export interface PriceAlertTriggeredPayload {
  alert_id: number;
  asset_id: string;
  target_price: number;
  direction: 'above' | 'below';
  current_price: number;
}

interface RealTimeContextType {
  connected: boolean;
  livePrices: Record<string, number>;
  getLivePrice: (assetId: string | number) => number | undefined;
  livePriceHistory: Record<string, PricePoint[]>;
  getLivePriceHistory: (assetId: string | number) => PricePoint[];
  lastWalletUpdate: WalletUpdatePayload | null;
  lastBalanceUpdate: BalanceUpdatePayload | null;
  lastPriceAlertTriggered: PriceAlertTriggeredPayload | null;
  clearLastPriceAlertTriggered: () => void;
}

const RealTimeContext = createContext<RealTimeContextType | undefined>(undefined);

const MAX_LIVE_HISTORY = 500;

export function RealTimeProvider({ children }: { children: React.ReactNode }) {
  const { user, refreshProfile } = useAuth();
  const [connected, setConnected] = useState(false);
  const [livePrices, setLivePrices] = useState<Record<string, number>>({});
  const [livePriceHistory, setLivePriceHistory] = useState<Record<string, PricePoint[]>>({});
  const [lastWalletUpdate, setLastWalletUpdate] = useState<WalletUpdatePayload | null>(null);
  const [lastBalanceUpdate, setLastBalanceUpdate] = useState<BalanceUpdatePayload | null>(null);
  const [lastPriceAlertTriggered, setLastPriceAlertTriggered] = useState<PriceAlertTriggeredPayload | null>(null);
  const socketRef = useRef<Socket | null>(null);

  const clearLastPriceAlertTriggered = useCallback(() => setLastPriceAlertTriggered(null), []);

  const getLivePrice = useCallback((assetId: string | number) => {
    const key = String(assetId);
    return livePrices[key];
  }, [livePrices]);

  const getLivePriceHistory = useCallback((assetId: string | number) => {
    const key = String(assetId);
    return livePriceHistory[key] ?? [];
  }, [livePriceHistory]);

  useEffect(() => {
    const baseUrl = getApiBaseUrl().replace(/\/$/, '');
    const url = baseUrl.startsWith('http') ? baseUrl : `http://${baseUrl}`;
    let mounted = true;

    const connect = async () => {
      const token = await getToken();
      const opts: { query?: { token?: string }; transports?: string[] } = {};
      if (token) opts.query = { token };
      const socket = io(url, {
        ...opts,
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
        timeout: 20000,
      });

      if (!mounted) {
        socket.disconnect();
        return;
      }
      socketRef.current = socket;

      socket.on('connect', () => mounted && setConnected(true));
      socket.on('disconnect', () => mounted && setConnected(false));
      socket.on('connect_error', () => mounted && setConnected(false));

      socket.on('MARKET_UPDATE', (payload: Array<{ id: number; price: number }>) => {
        if (!mounted || !Array.isArray(payload)) return;
        setLivePrices((prev) => {
          const next = { ...prev };
          payload.forEach(({ id, price }) => {
            next[String(id)] = price;
          });
          return next;
        });
      });

      socket.on('WALLET_UPDATE', (payload: WalletUpdatePayload) => {
        if (mounted && payload && typeof payload.secGain === 'number') {
          setLastWalletUpdate({ secGain: payload.secGain, timestamp: payload.timestamp ?? Date.now() });
        }
      });

      socket.on('BALANCE_UPDATE', (payload: BalanceUpdatePayload) => {
        if (mounted && payload && typeof payload.balance === 'number') {
          setLastBalanceUpdate({ balance: payload.balance });
          refreshProfile();
        }
      });

      socket.on('PRICE_HISTORY_POINT', (payload: { assetId: number; price: number; timestamp: number }) => {
        if (!mounted || !payload || typeof payload.assetId === 'undefined') return;
        const key = String(payload.assetId);
        const point: PricePoint = { price: payload.price, timestamp: payload.timestamp ?? Date.now() };
        setLivePriceHistory((prev) => {
          const list = [...(prev[key] ?? []), point];
          if (list.length > MAX_LIVE_HISTORY) list.shift();
          return { ...prev, [key]: list };
        });
      });
    };

    connect();

    return () => {
      mounted = false;
      const s = socketRef.current;
      if (s) {
        s.removeAllListeners();
        s.disconnect();
      }
      socketRef.current = null;
      setConnected(false);
      setLivePrices({});
      setLivePriceHistory({});
      setLastWalletUpdate(null);
      setLastBalanceUpdate(null);
      setLastPriceAlertTriggered(null);
    };
  }, [user?.id, refreshProfile]);

  const value: RealTimeContextType = {
    connected,
    livePrices,
    getLivePrice,
    livePriceHistory,
    getLivePriceHistory,
    lastWalletUpdate,
    lastBalanceUpdate,
    lastPriceAlertTriggered,
    clearLastPriceAlertTriggered,
  };

  return (
    <RealTimeContext.Provider value={value}>
      {children}
    </RealTimeContext.Provider>
  );
}

export function useRealTime() {
  const ctx = useContext(RealTimeContext);
  if (ctx === undefined) {
    throw new Error('useRealTime must be used within a RealTimeProvider');
  }
  return ctx;
}
