import { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Heart,
  Bell,
  TrendingUp,
  TrendingDown,
  BarChart3,
  Info,
} from 'lucide-react-native';
import { assets as assetsApi, watchlist } from '@/lib/api';
import { useRealTime } from '@/contexts/RealTimeContext';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency, formatFragmentPrice, formatPercent } from '@/lib/format';
import { aprPercentToApyPercent } from '@/lib/finance';
import type { Asset } from '@/types/database';
import PriceChart from '@/components/PriceChart';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const ACCENT = '#FF7A5A';
const BG = '#F2F3F5';
const CARD_BG = '#FFFFFF';
const TEXT = '#1F1F1F';
const TEXT_MUTED = '#6F6F6F';

type TabKey = 'chart' | 'profile';

function toMs(ts: string | number | undefined): number {
  if (ts == null) return 0;
  if (typeof ts === 'number') return ts < 1e12 ? ts * 1000 : ts;
  const d = new Date(ts).getTime();
  return Number.isNaN(d) ? 0 : d;
}

export default function TradingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, profile, refreshProfile, isGuest } = useAuth();
  const { getLivePrice, getLivePriceHistory } = useRealTime();
  const [asset, setAsset] = useState<Asset | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('chart');
  const [timeframe, setTimeframe] = useState<'1M' | '3M' | '6M' | '1Y' | 'All'>('3M');
  const [isFavorite, setIsFavorite] = useState(false);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    const sid = id == null ? '' : String(id).trim();
    if (!sid) {
      setAsset(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    assetsApi
      .details(sid)
      .then(setAsset)
      .catch(() => {
        assetsApi.all().then((list) => {
          const found = (list ?? []).find((a: { id?: string }) => String(a?.id) === sid) as Asset | undefined;
          setAsset(found ?? null);
        }).catch(() => setAsset(null));
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!asset?.id || !user || isGuest) return;
    watchlist.check(asset.id).then((r) => setIsFavorite(r?.is_favorite ?? false)).catch(() => setIsFavorite(false));
  }, [asset?.id, user, isGuest]);

  const toggleFavorite = () => {
    if (!asset?.id || isGuest) return;
    if (isFavorite) {
      watchlist.remove(asset.id).then(() => setIsFavorite(false)).catch(() => {});
    } else {
      watchlist.add(asset.id).then(() => setIsFavorite(true)).catch(() => {});
    }
  };

  const livePrice = asset ? getLivePrice(asset.id) : undefined;
  const effectivePrice = livePrice ?? asset?.fragment_price ?? 0;
  const liveHistory = asset ? getLivePriceHistory(asset.id) : [];
  const priceHistoryForChart = useMemo(() => {
    if (!asset) return [];
    const staticHistory = (asset.price_history ?? []).map((p) => ({ price: p.price, timestamp: p.timestamp }));
    if (liveHistory.length === 0) return staticHistory;
    const byTime = new Map<number, { price: number; timestamp: string }>();
    staticHistory.forEach((p) => byTime.set(toMs(p.timestamp), { price: p.price, timestamp: p.timestamp }));
    liveHistory.forEach((p) =>
      byTime.set(p.timestamp, { price: p.price, timestamp: new Date(p.timestamp).toISOString() })
    );
    return Array.from(byTime.values()).sort((a, b) => toMs(a.timestamp) - toMs(b.timestamp));
  }, [asset, liveHistory]);

  const stats = useMemo(() => {
    if (!asset || !priceHistoryForChart.length) {
      const p = effectivePrice;
      return {
        open: p,
        high: p,
        low: p,
        vol: 0,
        pe: 0,
        mktCap: asset?.total_value ?? 0,
        high52w: p,
        low52w: p,
        avgVol: 0,
        yield: asset?.base_yield_percent ?? asset?.current_yield_percent ?? 0,
        beta: 1.23,
        eps: 0,
      };
    }
    const prices = priceHistoryForChart.map((d) => d.price);
    const now = Date.now();
    const oneYear = 365 * 24 * 60 * 60 * 1000;
    const lastYear = priceHistoryForChart.filter((d) => toMs(d.timestamp) >= now - oneYear);
    const lastYearPrices = lastYear.length ? lastYear.map((d) => d.price) : prices;
    return {
      open: prices[0] ?? effectivePrice,
      high: Math.max(...prices, effectivePrice),
      low: Math.min(...prices, effectivePrice),
      vol: 123.49,
      pe: 30.23,
      mktCap: asset.total_value ?? 0,
      high52w: lastYearPrices.length ? Math.max(...lastYearPrices) : effectivePrice,
      low52w: lastYearPrices.length ? Math.min(...lastYearPrices) : effectivePrice,
      avgVol: 83.89,
      yield: asset.base_yield_percent ?? asset.current_yield_percent ?? 0,
      beta: 1.23,
      eps: 5.83,
    };
  }, [asset, priceHistoryForChart, effectivePrice]);

  const changePercent = useMemo(() => {
    if (!priceHistoryForChart.length || stats.open <= 0) return 0;
    return ((effectivePrice - stats.open) / stats.open) * 100;
  }, [effectivePrice, stats.open, priceHistoryForChart.length]);

  const handleBuy = () => {
    if (isGuest || !profile) {
      Alert.alert('Sign in', 'Sign in to buy fragments.');
      return;
    }
    router.push(`/asset/${id}`);
  };

  const goToPriceAlert = () => {
    router.push(`/price-alerts?assetId=${id}`);
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color={ACCENT} />
      </View>
    );
  }

  if (!asset) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.errorText}>Asset not found</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const tabs: { key: TabKey; label: string; icon: typeof BarChart3 }[] = [
    { key: 'chart', label: 'Chart', icon: BarChart3 },
    { key: 'profile', label: 'Profile', icon: Info },
  ];

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => router.back()} activeOpacity={0.8}>
          <ArrowLeft size={24} color={TEXT} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{asset.name}</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.headerBtn} onPress={goToPriceAlert} activeOpacity={0.8}>
            <Bell size={22} color={TEXT} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerBtn} onPress={toggleFavorite} activeOpacity={0.8}>
            <Heart size={22} color={isFavorite ? ACCENT : TEXT} fill={isFavorite ? ACCENT : 'transparent'} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Price + Change */}
        <View style={styles.priceRow}>
          <View style={styles.priceBlock}>
            <Text style={styles.priceValue}>{formatFragmentPrice(effectivePrice)}</Text>
            <View style={styles.changeRow}>
              {changePercent >= 0 ? (
                <TrendingUp size={18} color="#22c55e" />
              ) : (
                <TrendingDown size={18} color="#ef4444" />
              )}
              <Text style={[styles.changeText, { color: changePercent >= 0 ? '#22c55e' : '#ef4444' }]}>
                {formatPercent(Math.abs(changePercent), { decimals: 2 })}
              </Text>
            </View>
          </View>
        </View>

        {/* Tabs */}
        <View style={styles.tabRow}>
          {tabs.map(({ key, label, icon: Icon }) => (
            <TouchableOpacity
              key={key}
              style={[styles.tab, activeTab === key && styles.tabActive]}
              onPress={() => setActiveTab(key)}
              activeOpacity={0.8}
            >
              <Icon size={16} color={activeTab === key ? '#FFF' : TEXT_MUTED} />
              <Text style={[styles.tabText, activeTab === key && styles.tabTextActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Tab content */}
        {activeTab === 'chart' && (
          <>
            <View style={styles.chartCard}>
              <PriceChart
                data={priceHistoryForChart}
                currentPrice={effectivePrice}
                height={220}
                width={SCREEN_WIDTH - 32 - 48}
              />
            </View>
            <View style={styles.timeframeRow}>
              {(['1M', '3M', '6M', '1Y', 'All'] as const).map((tf) => (
                <TouchableOpacity
                  key={tf}
                  style={[styles.timeframeBtn, timeframe === tf && styles.timeframeBtnActive]}
                  onPress={() => setTimeframe(tf)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.timeframeText, timeframe === tf && styles.timeframeTextActive]}>{tf}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        {activeTab === 'profile' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>About</Text>
            <Text style={styles.description}>{asset.description || 'No description.'}</Text>
            <View style={styles.detailGrid}>
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Total Value</Text>
                <Text style={styles.detailValue}>{formatCurrency(asset.total_value)}</Text>
              </View>
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>Total Fragments</Text>
                <Text style={styles.detailValue}>{Number(asset.total_fragments || 0).toLocaleString()}</Text>
              </View>
              <View style={styles.detailItem}>
                <Text style={styles.detailLabel}>APY</Text>
                <Text style={styles.detailValue}>{formatPercent(aprPercentToApyPercent(asset.base_yield_percent ?? 0))}</Text>
              </View>
            </View>
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Buy button */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.buyBtn, processing && styles.buyBtnDisabled]}
          onPress={handleBuy}
          disabled={processing}
          activeOpacity={0.9}
        >
          <LinearGradient colors={['#FFB199', ACCENT, '#FF5F6D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.buyBtnGradient}>
            <Text style={styles.buyBtnText}>Buy</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  centered: { justifyContent: 'center', alignItems: 'center' },
  errorText: { fontSize: 16, color: TEXT_MUTED, marginBottom: 16 },
  backBtn: { paddingVertical: 12, paddingHorizontal: 24, backgroundColor: ACCENT, borderRadius: 12 },
  backBtnText: { fontSize: 16, fontWeight: '600', color: '#FFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 12,
    backgroundColor: CARD_BG,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  headerBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: BG, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: TEXT, textAlign: 'center', marginHorizontal: 8 },
  headerRight: { flexDirection: 'row', gap: 4 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 20 },
  priceRow: { marginBottom: 16 },
  priceBlock: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap' },
  priceValue: { fontSize: 32, fontWeight: '700', color: TEXT },
  changeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  changeText: { fontSize: 16, fontWeight: '600' },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 10, backgroundColor: CARD_BG },
  tabActive: { backgroundColor: ACCENT },
  tabText: { fontSize: 12, fontWeight: '600', color: TEXT_MUTED },
  tabTextActive: { color: '#FFF' },
  chartCard: { backgroundColor: CARD_BG, borderRadius: 16, padding: 16, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2 },
  timeframeRow: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  timeframeBtn: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 8, backgroundColor: CARD_BG },
  timeframeBtnActive: { backgroundColor: ACCENT },
  timeframeText: { fontSize: 13, fontWeight: '600', color: TEXT_MUTED },
  timeframeTextActive: { color: '#FFF' },
  card: { backgroundColor: CARD_BG, borderRadius: 16, padding: 20, marginBottom: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2 },
  cardTitle: { fontSize: 18, fontWeight: '700', color: TEXT, marginBottom: 12 },
  description: { fontSize: 14, color: TEXT_MUTED, lineHeight: 22, marginBottom: 16 },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  detailItem: { width: '30%', padding: 12, backgroundColor: BG, borderRadius: 12 },
  detailLabel: { fontSize: 11, color: TEXT_MUTED, marginBottom: 4 },
  detailValue: { fontSize: 14, fontWeight: '700', color: TEXT },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, paddingBottom: 34, backgroundColor: CARD_BG, borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.06)' },
  buyBtn: { borderRadius: 24, overflow: 'hidden', shadowColor: ACCENT, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 6 },
  buyBtnDisabled: { opacity: 0.6 },
  buyBtnGradient: { paddingVertical: 16, alignItems: 'center', justifyContent: 'center' },
  buyBtnText: { fontSize: 18, fontWeight: '700', color: '#FFF' },
});
