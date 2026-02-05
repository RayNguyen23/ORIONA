import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { useRealTime } from './RealTimeContext';
import { portfolio, ghostEvents } from '@/lib/api';
import { SECONDS_PER_YEAR } from '@/lib/finance';
import type { GhostEvent } from '@/types/database';

/** Fragment shape from portfolio.fragments() API */
type PortfolioFragment = {
  asset_id?: number | string;
  fragments_owned?: number;
  asset?: { fragment_price?: number; current_yield_percent?: number };
};

interface DividendContextType {
  streamingBalance: number;
  yieldPerSecond: number;
  /** Portfolio value (sum of fragment value) — use for APY denominator */
  portfolioValue: number;
  /** Yearly yield in dollars from portfolio — use for APY numerator */
  totalYieldPerYear: number;
  activeGhostEvent: GhostEvent | null;
}

const DividendContext = createContext<DividendContextType | undefined>(undefined);

export function DividendProvider({ children }: { children: React.ReactNode }) {
  const { profile, user, isGuest } = useAuth();
  const { lastWalletUpdate, lastBalanceUpdate, getLivePrice, livePrices } = useRealTime();
  const [socketGain, setSocketGain] = useState(0);
  const [yieldPerSecond, setYieldPerSecond] = useState(0);
  const [portfolioValue, setPortfolioValue] = useState(0);
  const [totalYieldPerYear, setTotalYieldPerYear] = useState(0);
  const [activeGhostEvent, setActiveGhostEvent] = useState<GhostEvent | null>(null);
  const fragmentsRef = useRef<PortfolioFragment[]>([]);

  // Use lastBalanceUpdate when present so wallet balance updates in real time after buy/sell (like My Portfolio)
  const baseBalance = lastBalanceUpdate?.balance ?? profile?.wallet_balance ?? 0;
  const streamingBalance = baseBalance + socketGain;

  useEffect(() => {
    if (profile != null) {
      setSocketGain(0);
    }
  }, [profile?.wallet_balance]);

  useEffect(() => {
    if (lastWalletUpdate && typeof lastWalletUpdate.secGain === 'number') {
      setSocketGain((prev) => prev + lastWalletUpdate.secGain);
    }
  }, [lastWalletUpdate?.timestamp, lastWalletUpdate?.secGain]);

  useEffect(() => {
    const calculateYieldPerSecond = async () => {
      if (!user || isGuest) return;
      try {
        const fragments = await portfolio.fragments();
        fragmentsRef.current = (fragments || []) as PortfolioFragment[];
        if (!fragments?.length) {
          setYieldPerSecond(0);
          setPortfolioValue(0);
          setTotalYieldPerYear(0);
          return;
        }
        let totalYieldPerYearSum = 0;
        let portfolioValueSum = 0;
        fragments.forEach((frag: PortfolioFragment) => {
          if (frag.asset) {
            const livePrice = getLivePrice(String(frag.asset_id ?? ''));
            const price = livePrice ?? frag.asset.fragment_price ?? 0;
            const value = (frag.fragments_owned || 0) * price;
            const rate = (frag.asset.current_yield_percent || 0) / 100;
            portfolioValueSum += value;
            totalYieldPerYearSum += value * rate;
          }
        });
        setPortfolioValue(portfolioValueSum);
        setTotalYieldPerYear(totalYieldPerYearSum);
        setYieldPerSecond(totalYieldPerYearSum / SECONDS_PER_YEAR);
      } catch {
        setYieldPerSecond(0);
        setPortfolioValue(0);
        setTotalYieldPerYear(0);
      }
    };

    if (user && !isGuest) {
      calculateYieldPerSecond();
      const interval = setInterval(calculateYieldPerSecond, 10000);
      return () => clearInterval(interval);
    }
    setYieldPerSecond(0);
    setPortfolioValue(0);
    setTotalYieldPerYear(0);
  }, [user, isGuest, getLivePrice]);

  useEffect(() => {
    if (fragmentsRef.current.length === 0) return;
    let totalYieldPerYearSum = 0;
    let portfolioValueSum = 0;
    fragmentsRef.current.forEach((frag) => {
      if (frag.asset) {
        const livePrice = getLivePrice(String(frag.asset_id ?? ''));
        const price = livePrice ?? frag.asset.fragment_price ?? 0;
        const value = (frag.fragments_owned || 0) * price;
        const rate = (frag.asset.current_yield_percent || 0) / 100;
        portfolioValueSum += value;
        totalYieldPerYearSum += value * rate;
      }
    });
    setPortfolioValue(portfolioValueSum);
    setTotalYieldPerYear(totalYieldPerYearSum);
    setYieldPerSecond(totalYieldPerYearSum / SECONDS_PER_YEAR);
  }, [getLivePrice, livePrices]);

  useEffect(() => {
    const fetchActive = async () => {
      try {
        const data = await ghostEvents.active();
        if (data && data.is_active) {
          setActiveGhostEvent({
            id: data.id ?? '',
            name: data.name ?? '',
            type: (data.type as 'positive' | 'negative') ?? 'positive',
            description: data.description ?? '',
            effect: data.effect ?? '',
            yield_modifier: data.yield_modifier ?? 0,
            trading_tax_modifier: data.trading_tax_modifier ?? 0,
            duration_minutes: data.duration_minutes ?? 0,
            is_active: true,
            started_at: data.started_at ?? null,
            ends_at: data.ends_at ?? null,
            created_at: data.created_at ?? new Date().toISOString(),
          });
        } else {
          setActiveGhostEvent(null);
        }
      } catch {
        setActiveGhostEvent(null);
      }
    };

    fetchActive();
    const interval = setInterval(fetchActive, 15000);
    return () => clearInterval(interval);
  }, []);

  return (
    <DividendContext.Provider value={{ streamingBalance, yieldPerSecond, portfolioValue, totalYieldPerYear, activeGhostEvent }}>
      {children}
    </DividendContext.Provider>
  );
}

export const useDividend = () => {
  const context = useContext(DividendContext);
  if (context === undefined) {
    throw new Error('useDividend must be used within a DividendProvider');
  }
  return context;
};
