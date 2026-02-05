import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Animated, Linking, Alert } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { useDividend } from '@/contexts/DividendContext';
import { LinearGradient } from 'expo-linear-gradient';
import { Zap, TrendingUp, DollarSign, AlertCircle, Activity, Users, Award, Sparkles, TrendingDown, ShoppingBag, Clock, ArrowDownToLine, ArrowUpFromLine, History, Heart } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { portfolio, market, watchlist, assets as assetsApi } from '@/lib/api';
import { env } from '@/lib/env';
import { aprToApy, aprPercentToApyPercent } from '@/lib/finance';
import { formatCurrency, formatPercent, formatCompact, formatCount } from '@/lib/format';
import { useLanguage } from '@/contexts/LanguageContext';
import type { UserFragment, Asset, WhaleActivity, MarketStats } from '@/types/database';

interface DividendTick {
  id: string;
  amount: number;
  assetName: string;
  source: string;
}

interface TrendingAsset extends Asset {
  priceChange24h: number;
  tradeVolume24h: number;
}

export default function Home() {
  const { user, isGuest, profile, refreshProfile } = useAuth();
  const { t } = useLanguage();
  const { streamingBalance, yieldPerSecond, portfolioValue, totalYieldPerYear, activeGhostEvent } = useDividend();
  const router = useRouter();
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const [dividendTicks, setDividendTicks] = useState<DividendTick[]>([]);
  const [topAssets, setTopAssets] = useState<(UserFragment & { asset: Asset })[]>([]);
  const [marketStats, setMarketStats] = useState<MarketStats | null>(null);
  const [trendingAssets, setTrendingAssets] = useState<TrendingAsset[]>([]);
  const [whaleActivities, setWhaleActivities] = useState<(WhaleActivity & { asset?: Asset })[]>([]);
  const [ghostEventEndTime, setGhostEventEndTime] = useState<Date | null>(null);
  const [watchlistAssets, setWatchlistAssets] = useState<Asset[]>([]);

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.02,
          duration: 2000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 2000,
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, []);

  useEffect(() => {
    if (activeGhostEvent?.ends_at) {
      setGhostEventEndTime(new Date(activeGhostEvent.ends_at));
    } else {
      setGhostEventEndTime(null);
    }
  }, [activeGhostEvent]);

  useEffect(() => {
    fetchTopAssets();
    fetchMarketStats();
    fetchTrendingAssets();
    fetchWhaleActivity();
  }, [profile]);

  useEffect(() => {
    if (user && !isGuest) {
      (async () => {
        try {
          const [favRes, allList] = await Promise.all([watchlist.list(), assetsApi.all()]);
          const ids = (favRes?.asset_ids ?? []).map(String);
          const all = (allList ?? []) as Asset[];
          const list = all.filter((a) => ids.includes(String(a.id)));
          setWatchlistAssets(list);
        } catch {
          setWatchlistAssets([]);
        }
      })();
    } else {
      setWatchlistAssets([]);
    }
  }, [user, isGuest]);

  useEffect(() => {
    const tickInterval = setInterval(() => {
      if (topAssets.length > 0) {
        const randomAsset = topAssets[Math.floor(Math.random() * topAssets.length)];
        const amount = Math.random() * 0.01;
        const sources = ['dividend', 'trading fee', 'ghost bonus'];
        const source = sources[Math.floor(Math.random() * sources.length)];

        const newTick: DividendTick = {
          id: Date.now().toString(),
          amount,
          assetName: randomAsset.asset?.name || 'Asset',
          source,
        };

        setDividendTicks(prev => [newTick, ...prev].slice(0, 5));
      }
    }, 3000);

    return () => clearInterval(tickInterval);
  }, [topAssets]);

  useEffect(() => {
    const interval = setInterval(() => {
      fetchMarketStats();
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  const fetchTopAssets = async () => {
    if (!profile?.id) return;
    try {
      const data = await portfolio.fragments();
      const sorted = (data || []).sort((a: { fragments_owned?: number }, b: { fragments_owned?: number }) => (b.fragments_owned ?? 0) - (a.fragments_owned ?? 0));
      setTopAssets((sorted as any[]).slice(0, 3));
    } catch {
      setTopAssets([]);
    }
  };

  const fetchMarketStats = async () => {
    try {
      const data = await market.stats();
      setMarketStats(data as MarketStats);
    } catch {
      setMarketStats(null);
    }
  };

  const fetchTrendingAssets = async () => {
    try {
      const data = await market.trending();
      const list = (data || []) as Asset[];
      const trending = list.slice(0, 5).map((asset) => ({
        ...asset,
        priceChange24h: (Math.random() - 0.3) * 10,
        tradeVolume24h: Math.random() * 100000,
      }));
      setTrendingAssets(trending);
    } catch {
      setTrendingAssets([]);
    }
  };

  const fetchWhaleActivity = async () => {
    try {
      const data = await market.whaleActivity();
      setWhaleActivities((data || []) as any[]);
    } catch {
      setWhaleActivities([]);
    }
  };

  const aprDecimal = portfolioValue > 0 ? totalYieldPerYear / portfolioValue : 0;
  const apyPercent = portfolioValue > 0 ? aprToApy(aprDecimal) * 100 : 0;
  const boostedAprDecimal = activeGhostEvent?.yield_modifier
    ? aprDecimal * (1 + activeGhostEvent.yield_modifier)
    : aprDecimal;
  const boostedApy = aprToApy(boostedAprDecimal) * 100;

  const todaysEarnings = profile?.todays_earnings || 0;
  const yesterdaysEarnings = profile?.yesterdays_earnings || 1;
  const earningsChange = yesterdaysEarnings > 0
    ? ((todaysEarnings - yesterdaysEarnings) / yesterdaysEarnings) * 100
    : 0;

  const getTimeRemaining = () => {
    if (!ghostEventEndTime) return '00:00';
    const now = new Date();
    const diff = ghostEventEndTime.getTime() - now.getTime();
    if (diff <= 0) return '00:00';
    const minutes = Math.floor(diff / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const [timeRemaining, setTimeRemaining] = useState(getTimeRemaining());

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeRemaining(getTimeRemaining());
    }, 1000);
    return () => clearInterval(interval);
  }, [ghostEventEndTime]);

  const getLevelName = (level: number) => {
    const keys = ['level_novice', 'level_trader', 'level_investor', 'level_strategist', 'level_baron', 'level_tycoon', 'level_magnate', 'level_titan'] as const;
    const idx = Math.min(level - 1, keys.length - 1);
    return idx >= 0 ? t(keys[idx]) : t('level_legend');
  };

  const calculatePortfolioValue = () => {
    return topAssets.reduce((sum, fragment) => {
      return sum + (fragment.fragments_owned * (fragment.asset?.fragment_price || 0));
    }, 0);
  };

  const calculateROI = (fragment: UserFragment & { asset: Asset }) => {
    const currentValue = fragment.fragments_owned * fragment.asset.fragment_price;
    const originalValue = fragment.fragments_owned * fragment.purchase_price_avg;
    return ((currentValue - originalValue) / originalValue) * 100;
  };

  const openWalletAction = (action: string) => {
    const base = (env.orionaApiUrl ?? '').trim().replace(/\/$/, '');
    const uuid = user?.uuid;

    if (action === 'deposit') {
      if (uuid) {
        const email = user?.email ? encodeURIComponent(user.email) : '';
        const url = email ? `${base}/client/payment/${uuid}?email=${email}` : `${base}/client/payment/${uuid}`;
        Linking.openURL(url);
      } else {
        Alert.alert(t('alerts_deposit'), t('alerts_pleaseLoginDeposit'));
      }
      return;
    }
    if (action === 'withdraw') {
      if (uuid) {
        Linking.openURL(`${base}/client/withdraw/${uuid}`);
      } else {
        Alert.alert(t('alerts_withdraw'), t('alerts_pleaseLoginWithdraw'));
      }
      return;
    }
    if (action === 'history') {
      if (isGuest) {
        Alert.alert(t('alerts_transactionHistory'), t('alerts_pleaseLoginHistory'));
        return;
      }
      router.push('/transactions');
      return;
    }
    Linking.openURL('https://scarlet-technology.com');
  };

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.logo}>ORIONA</Text>
          <Text style={styles.slogan}>{t('common_liveConsole')}</Text>
        </View>

        {/* Hero Wallet Section */}
        <View style={styles.heroCard}>
          <LinearGradient
            colors={['#FFB199', '#FF7A5A', '#FF5F6D']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroGradient}
          >
            <View style={styles.streamingBadge}>
              <Activity size={12} color="#FFFFFF" />
              <Text style={styles.streamingText}>{t('home_streamingDividends')}</Text>
            </View>

            <Text style={styles.walletLabel}>{t('home_totalWalletBalance')}</Text>
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <Text style={styles.walletBalance}>
                {formatCurrency(streamingBalance)}
              </Text>
            </Animated.View>

            <View style={styles.heroStats}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>{t('home_todaysEarnings')}</Text>
                <Text style={styles.heroStatValue}>+{formatCurrency(todaysEarnings)}</Text>
                <Text style={[styles.heroStatChange, earningsChange >= 0 ? styles.positive : styles.negative]}>
                  {formatPercent(earningsChange, { signed: true, decimals: 1 })} {t('home_vsYesterday')}
                </Text>
              </View>

              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>{t('home_yieldRate')}</Text>
                <Text style={styles.heroStatValue}>{formatPercent(apyPercent)} APY</Text>
                {boostedApy !== apyPercent && (
                  <Text style={styles.heroStatBoost}>
                    🚀 {formatPercent(boostedApy)} {t('home_boosted')}
                  </Text>
                )}
              </View>
            </View>
          </LinearGradient>
        </View>

        {/* Wallet Actions */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <DollarSign size={18} color="#FF7A5A" />
            <Text style={styles.sectionTitle}>{t('home_walletActions')}</Text>
          </View>
          <View style={styles.walletActionsGrid}>
            <TouchableOpacity
              style={styles.walletActionButton}
              onPress={() => openWalletAction('deposit')}
              activeOpacity={0.8}
            >
              <View style={styles.walletActionIconCircle}>
                <ArrowDownToLine size={20} color="#FF7A5A" />
              </View>
              <Text style={styles.walletActionText}>{t('home_deposit')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.walletActionButton}
              onPress={() => openWalletAction('withdraw')}
              activeOpacity={0.8}
            >
              <View style={styles.walletActionIconCircle}>
                <ArrowUpFromLine size={20} color="#FF7A5A" />
              </View>
              <Text style={styles.walletActionText}>{t('home_withdraw')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.walletActionButton}
              onPress={() => openWalletAction('history')}
              activeOpacity={0.8}
            >
              <View style={styles.walletActionIconCircle}>
                <History size={20} color="#FF7A5A" />
              </View>
              <Text style={styles.walletActionText}>{t('home_history')}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Watchlist */}
        {watchlistAssets.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Heart size={18} color="#FF7A5A" />
              <Text style={styles.sectionTitle}>{t('home_watchlist') ?? 'Watchlist'}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.trendingScroll}>
              {watchlistAssets.map((asset) => (
                <TouchableOpacity
                  key={asset.id}
                  style={styles.trendingCard}
                  onPress={() => router.push(`/asset/${asset.id}`)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.trendingName} numberOfLines={1}>{asset.name}</Text>
                  <Text style={styles.trendingPrice}>
                    {formatCurrency(asset.fragment_price ?? 0, { minDecimals: 2, maxDecimals: 4 })}
                  </Text>
                  <View style={styles.trendingYield}>
                    <Text style={styles.trendingYieldText}>
                      {formatPercent(aprPercentToApyPercent(asset.current_yield_percent ?? 0))} {t('common_yield')}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Real-Time Dividend Feed */}
        {dividendTicks.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Sparkles size={18} color="#FF7A5A" />
              <Text style={styles.sectionTitle}>{t('home_liveActivity')}</Text>
            </View>
            <View style={styles.tickerCard}>
              {dividendTicks.map((tick, index) => (
                <View key={tick.id} style={[styles.tickItem, { opacity: 1 - (index * 0.15) }]}>
                  <Text style={styles.tickAmount}>+{formatCurrency(tick.amount, { minDecimals: 4, maxDecimals: 4 })}</Text>
                  <Text style={styles.tickSource}>{t('home_from')} {tick.assetName}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Active Ghost Protocol */}
        {activeGhostEvent && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Zap size={18} color="#FF7A5A" />
              <Text style={styles.sectionTitle}>{t('home_ghostProtocolActive')}</Text>
            </View>
            <View style={styles.ghostCard}>
              <View style={styles.ghostHeader}>
                <View style={styles.ghostInfo}>
                  <Text style={styles.ghostName}>{activeGhostEvent.name}</Text>
                  <Text style={styles.ghostDesc}>{activeGhostEvent.description}</Text>
                </View>
                <View style={styles.ghostTimer}>
                  <Clock size={16} color="#FF7A5A" />
                  <Text style={styles.ghostTime}>{timeRemaining}</Text>
                </View>
              </View>
              <View style={styles.ghostEffects}>
                <View style={[styles.ghostEffect, activeGhostEvent.type === 'positive' ? styles.effectPositive : styles.effectNegative]}>
                  <Text style={styles.ghostEffectText}>{activeGhostEvent.effect}</Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* My Asset Performance */}
        {topAssets.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <TrendingUp size={18} color="#FF7A5A" />
              <Text style={styles.sectionTitle}>{t('home_topHoldings')}</Text>
            </View>
            {topAssets.map((fragment) => {
              const roi = calculateROI(fragment);
              return (
                <TouchableOpacity
                  key={fragment.id}
                  style={styles.assetCard}
                  onPress={() => router.push(`/asset/${fragment.asset_id}`)}
                  activeOpacity={0.8}
                >
                  <View style={styles.assetInfo}>
                    <Text style={styles.assetName}>{fragment.asset?.name}</Text>
                    <Text style={styles.assetFragments}>
                      {formatCount(fragment.fragments_owned)} {t('common_fragments')}
                    </Text>
                  </View>
                  <View style={styles.assetStats}>
                    <Text style={styles.assetValue}>
                      {formatCurrency(fragment.fragments_owned * fragment.asset.fragment_price)}
                    </Text>
                    <Text style={[styles.assetROI, roi >= 0 ? styles.positive : styles.negative]}>
                      {formatPercent(roi, { signed: true })} {t('common_roi')}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              style={styles.viewMoreButton}
              onPress={() => router.push('/portfolio')}
              activeOpacity={0.8}
            >
              <Text style={styles.viewMoreText}>{t('home_viewFullPortfolio')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Market Pulse */}
        {marketStats && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Activity size={18} color="#FF7A5A" />
              <Text style={styles.sectionTitle}>{t('home_marketPulse')}</Text>
            </View>
            <View style={styles.marketGrid}>
              <View style={styles.marketStat}>
                <Text style={styles.marketLabel}>{t('home_totalTvl')}</Text>
                <Text style={styles.marketValue}>
                  {formatCompact(marketStats.total_tvl ?? 0)}
                </Text>
              </View>
              <View style={styles.marketStat}>
                <Text style={styles.marketLabel}>{t('home_volume24h')}</Text>
                <Text style={styles.marketValue}>
                  {formatCompact(marketStats.volume_24h ?? 0)}
                </Text>
              </View>
              <View style={styles.marketStat}>
                <Text style={styles.marketLabel}>{t('home_fees24h')}</Text>
                <Text style={styles.marketValue}>
                  {formatCurrency(marketStats.fees_24h ?? 0, { minDecimals: 0, maxDecimals: 0 })}
                </Text>
              </View>
              <View style={styles.marketStat}>
                <Text style={styles.marketLabel}>{t('home_tradesPerHour')}</Text>
                <Text style={styles.marketValue}>
                  {marketStats.trades_last_hour ?? 0}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Trending Assets */}
        {trendingAssets.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <TrendingUp size={18} color="#FF7A5A" />
              <Text style={styles.sectionTitle}>{t('home_trendingAssets')}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.trendingScroll}>
              {trendingAssets.map((asset) => (
                <TouchableOpacity
                  key={asset.id}
                  style={styles.trendingCard}
                  onPress={() => router.push(`/asset/${asset.id}`)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.trendingName}>{asset.name}</Text>
                  <Text style={styles.trendingPrice}>
                    {formatCurrency(asset.fragment_price ?? 0, { minDecimals: 2, maxDecimals: 4 })}
                  </Text>
                  <Text style={[styles.trendingChange, (asset.priceChange24h ?? 0) >= 0 ? styles.positive : styles.negative]}>
                    {formatPercent(asset.priceChange24h ?? 0, { signed: true })}
                  </Text>
                  <View style={styles.trendingYield}>
                    <Text style={styles.trendingYieldText}>
                      {formatPercent(aprPercentToApyPercent(asset.current_yield_percent ?? 0))} {t('common_yield')}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Whale Activity */}
        {whaleActivities.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Users size={18} color="#FF7A5A" />
              <Text style={styles.sectionTitle}>{t('home_whaleActivity')}</Text>
            </View>
            <View style={styles.whaleCard}>
              {whaleActivities.slice(0, 5).map((activity, index) => (
                <View key={activity.id} style={styles.whaleItem}>
                  <Text style={styles.whaleEmoji}>🐳</Text>
                  <Text style={styles.whaleText}>
                    Whale {activity.action === 'buy' ? t('home_whaleBought') : t('home_whaleSold')}{' '}
                    {formatCount(activity.fragments)} {t('home_whaleFragmentsOf')} {activity.asset?.name}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* XP & Level */}
        {profile && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Award size={18} color="#FF7A5A" />
              <Text style={styles.sectionTitle}>{t('home_yourProgress')}</Text>
            </View>
            <View style={styles.xpCard}>
              <View style={styles.xpHeader}>
                <View>
                  <Text style={styles.xpLevel}>{t('home_level')} {profile.level}</Text>
                  <Text style={styles.xpLevelName}>{getLevelName(profile.level)}</Text>
                </View>
                <Text style={styles.xpPoints}>{profile.xp} XP</Text>
              </View>
              <View style={styles.xpBar}>
                <View style={[styles.xpFill, { width: `${(profile.xp % 1000) / 10}%` }]} />
              </View>
              <Text style={styles.xpRank}>
                {t('home_topInvestors', Math.round(profile.rank_percentile).toString())}
              </Text>
            </View>
          </View>
        )}

        {/* AI Insight */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Sparkles size={18} color="#FF7A5A" />
            <Text style={styles.sectionTitle}>{t('home_smartInsight')}</Text>
          </View>
          <View style={styles.insightCard}>
            <Text style={styles.insightText}>
              {topAssets.length > 0
                ? t('home_bestPerformingAsset', topAssets[0].asset?.name ?? '', formatPercent(calculateROI(topAssets[0]), { signed: true }))
                : t('home_startInvesting')}
            </Text>
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.section}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push('/marketplace')}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={['#FFB199', '#FF7A5A', '#FF5F6D']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.actionGradient}
            >
              <ShoppingBag size={20} color="#FFFFFF" />
              <Text style={styles.actionText}>{t('home_browseMarketplace')}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F3F5',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 110,
  },
  header: {
    paddingTop: 60,
    paddingHorizontal: 24,
    alignItems: 'center',
    marginBottom: 24,
  },
  logo: {
    fontSize: 32,
    fontWeight: '700',
    color: '#1F1F1F',
    letterSpacing: 2,
  },
  slogan: {
    fontSize: 13,
    color: '#6F6F6F',
    marginTop: 6,
    fontWeight: '500',
    letterSpacing: 0.5,
  },
  heroCard: {
    marginHorizontal: 24,
    marginBottom: 20,
    borderRadius: 32,
    overflow: 'hidden',
    shadowColor: '#FF7A5A',
    shadowOffset: { width: 0, height: 15 },
    shadowOpacity: 0.35,
    shadowRadius: 30,
    elevation: 12,
  },
  heroGradient: {
    padding: 24,
  },
  streamingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginBottom: 16,
  },
  streamingText: {
    fontSize: 11,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  walletLabel: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.85)',
    marginBottom: 8,
    fontWeight: '500',
  },
  walletBalance: {
    fontSize: 44,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 20,
  },
  heroStats: {
    flexDirection: 'row',
    gap: 20,
  },
  heroStat: {
    flex: 1,
  },
  heroStatLabel: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.7)',
    marginBottom: 6,
    fontWeight: '500',
  },
  heroStatValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  heroStatChange: {
    fontSize: 11,
    fontWeight: '600',
  },
  heroStatBoost: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  positive: {
    color: 'rgba(255, 255, 255, 0.9)',
  },
  negative: {
    color: 'rgba(255, 255, 255, 0.7)',
  },
  section: {
    marginHorizontal: 24,
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F1F1F',
  },
  tickerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 15,
    elevation: 4,
  },
  tickItem: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.04)',
  },
  tickAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#34C759',
    marginBottom: 2,
  },
  tickSource: {
    fontSize: 12,
    color: '#6F6F6F',
  },
  ghostCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 25,
    elevation: 5,
  },
  ghostHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  ghostInfo: {
    flex: 1,
  },
  ghostName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 6,
  },
  ghostDesc: {
    fontSize: 13,
    color: '#6F6F6F',
    lineHeight: 18,
  },
  ghostTimer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 122, 90, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  ghostTime: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FF7A5A',
  },
  ghostEffects: {
    flexDirection: 'row',
    gap: 8,
  },
  ghostEffect: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
  },
  effectPositive: {
    backgroundColor: 'rgba(52, 199, 89, 0.1)',
  },
  effectNegative: {
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
  },
  ghostEffectText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1F1F1F',
  },
  assetCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 15,
    elevation: 4,
  },
  assetInfo: {
    flex: 1,
  },
  assetName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1F1F1F',
    marginBottom: 4,
  },
  assetFragments: {
    fontSize: 12,
    color: '#6F6F6F',
  },
  assetStats: {
    alignItems: 'flex-end',
  },
  assetValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 4,
  },
  assetROI: {
    fontSize: 12,
    fontWeight: '600',
  },
  viewMoreButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.06)',
  },
  viewMoreText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FF7A5A',
  },
  marketGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  marketStat: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    width: '48%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 15,
    elevation: 4,
  },
  marketLabel: {
    fontSize: 12,
    color: '#6F6F6F',
    marginBottom: 8,
    fontWeight: '500',
  },
  marketValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1F1F1F',
  },
  trendingScroll: {
    marginLeft: -24,
    paddingLeft: 24,
  },
  trendingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    marginRight: 12,
    width: 160,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 15,
    elevation: 4,
  },
  trendingName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F1F1F',
    marginBottom: 8,
  },
  trendingPrice: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 6,
  },
  trendingChange: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  trendingYield: {
    backgroundColor: 'rgba(255, 122, 90, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  trendingYieldText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FF7A5A',
  },
  whaleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 15,
    elevation: 4,
  },
  whaleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.04)',
  },
  whaleEmoji: {
    fontSize: 20,
  },
  whaleText: {
    flex: 1,
    fontSize: 12,
    color: '#6F6F6F',
    lineHeight: 18,
  },
  xpCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 25,
    elevation: 5,
  },
  xpHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  xpLevel: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 4,
  },
  xpLevelName: {
    fontSize: 14,
    color: '#FF7A5A',
    fontWeight: '600',
  },
  xpPoints: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FF7A5A',
  },
  xpBar: {
    height: 8,
    backgroundColor: 'rgba(255, 122, 90, 0.1)',
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 12,
  },
  xpFill: {
    height: '100%',
    backgroundColor: '#FF7A5A',
    borderRadius: 8,
  },
  xpRank: {
    fontSize: 13,
    color: '#6F6F6F',
    fontWeight: '500',
  },
  insightCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 15,
    elevation: 4,
  },
  insightText: {
    fontSize: 14,
    color: '#1F1F1F',
    lineHeight: 20,
    fontWeight: '500',
  },
  actionButton: {
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#FF7A5A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 8,
  },
  actionGradient: {
    paddingVertical: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  actionText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  walletActionsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  walletActionButton: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 15,
    elevation: 4,
  },
  walletActionIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 122, 90, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  walletActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1F1F1F',
  },
});
