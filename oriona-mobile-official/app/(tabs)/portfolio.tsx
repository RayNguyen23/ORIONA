import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Switch,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { portfolio, assetDisplayImageUrl, assetViewerUrl } from '@/lib/api';
import { aprPercentToApyPercent } from '@/lib/finance';
import { formatCurrency, formatPercent, formatCount } from '@/lib/format';
import type { UserFragment } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useRealTime } from '@/contexts/RealTimeContext';
import { useRouter } from 'expo-router';
import { ArrowUp, ArrowDown, Package, Wallet, TrendingUp, Layers } from 'lucide-react-native';
import AssetViewerWebView from '@/components/AssetViewerWebView';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const PAD = 16;
const GAP = 12;
const GRID_COLS = 2;
const TILE_SIZE = (SCREEN_WIDTH - PAD * 2 - GAP) / GRID_COLS;
const TILE_IMAGE_H = TILE_SIZE * 0.65;

export default function Portfolio() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { getLivePrice, livePrices } = useRealTime();
  const router = useRouter();
  const [fragments, setFragments] = useState<UserFragment[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalValue, setTotalValue] = useState(0);
  const [totalYield, setTotalYield] = useState(0);
  const [totalCost, setTotalCost] = useState(0);
  const [totalPnl, setTotalPnl] = useState(0);

  useEffect(() => {
    if (user) {
      fetchPortfolio();
    }
  }, [user]);

  useEffect(() => {
    if (fragments.length === 0) return;
    let total = 0;
    let yieldTotal = 0;
    let costTotal = 0;
    fragments.forEach((fragment: any) => {
      if (fragment.asset) {
        const livePrice = getLivePrice(fragment.asset_id ?? fragment.asset?.id ?? '');
        const price = livePrice ?? fragment.asset.fragment_price ?? 0;
        const qty = fragment.fragments_owned ?? 0;
        const cost = qty * (fragment.purchase_price_avg ?? price);
        total += qty * price;
        costTotal += cost;
        yieldTotal += qty * price * ((fragment.asset.current_yield_percent ?? 0) / 100);
      }
    });
    setTotalValue(total);
    setTotalYield(yieldTotal);
    setTotalCost(costTotal);
    setTotalPnl(total - costTotal);
  }, [fragments, getLivePrice, livePrices]);

  const fetchPortfolio = async () => {
    if (!user) return;

    setLoading(true);
    try {
      const data = await portfolio.fragments();
      const list = (data || []) as (UserFragment & { asset?: { fragment_price?: number; current_yield_percent?: number } })[];
      setFragments(list);

      let total = 0;
      let yieldTotal = 0;
      let costTotal = 0;
      list.forEach((fragment: any) => {
        if (fragment.asset) {
          const livePrice = getLivePrice(fragment.asset_id ?? fragment.asset?.id ?? '');
          const price = livePrice ?? fragment.asset.fragment_price ?? 0;
          const qty = fragment.fragments_owned ?? 0;
          const cost = qty * (fragment.purchase_price_avg ?? price);
          total += qty * price;
          costTotal += cost;
          yieldTotal += (qty * price) * ((fragment.asset.current_yield_percent ?? 0) / 100);
        }
      });
      setTotalValue(total);
      setTotalYield(yieldTotal);
      setTotalCost(costTotal);
      setTotalPnl(total - costTotal);
    } catch {
      setFragments([]);
      setTotalValue(0);
      setTotalYield(0);
      setTotalCost(0);
      setTotalPnl(0);
    }
    setLoading(false);
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#FF7A5A" />
          <Text style={styles.loadingLabel}>{t('common_loading') ?? 'Loading portfolio...'}</Text>
        </View>
      </View>
    );
  }

  if (fragments.length === 0) {
    return (
      <View style={styles.container}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[styles.scrollContent, styles.emptyScrollContent]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text style={styles.title}>{t('portfolio_title')}</Text>
          </View>
          <View style={styles.emptyState}>
            <View style={styles.emptyIconWrap}>
              <Package size={48} color="#FF7A5A" strokeWidth={1.5} />
            </View>
            <Text style={styles.emptyTitle}>{t('portfolio_emptyTitle')}</Text>
            <Text style={styles.emptyText}>{t('portfolio_emptySubtitle')}</Text>
            <TouchableOpacity
              style={styles.emptyButton}
              onPress={() => router.push('/marketplace')}
              activeOpacity={0.8}
            >
              <LinearGradient
                colors={['#FFB199', '#FF7A5A', '#FF5F6D']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.buttonGradient}
              >
                <Text style={styles.buttonText}>{t('home_browseMarketplace')}</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>{t('portfolio_title')}</Text>
        </View>

        {/* Hero: gradient card with total value + PnL */}
        <View style={styles.heroWrap}>
          <LinearGradient
            colors={['#FFB199', '#FF7A5A', '#FF5F6D']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroCard}
          >
            <Text style={styles.heroLabel}>{t('portfolio_totalValue')}</Text>
            <Text style={styles.heroValue}>{formatCurrency(totalValue)}</Text>
            <View style={styles.heroPnlRow}>
              <Text style={[styles.heroPnl, totalPnl >= 0 ? styles.heroPnlUp : styles.heroPnlDown]}>
                {t('portfolio_totalPnl') ?? 'Total P&L'}: {totalPnl >= 0 ? '+' : ''}{formatCurrency(totalPnl)}
                {totalCost > 0 && ` (${formatPercent((totalPnl / totalCost) * 100, { signed: true })})`}
              </Text>
            </View>
            <Text style={styles.heroYield}>
              {t('portfolio_annualYield')}: {formatCurrency(totalYield)}
            </Text>
          </LinearGradient>
        </View>

        {/* Bento: 4 stat tiles */}
        <View style={styles.bentoRow}>
          <View style={styles.tile}>
            <Wallet size={22} color="#FF7A5A" />
            <Text style={styles.tileValue}>{formatCurrency(totalValue)}</Text>
            <Text style={styles.tileLabel}>{t('portfolio_totalValue')}</Text>
          </View>
          <View style={styles.tile}>
            <TrendingUp size={22} color="#FF7A5A" />
            <Text style={styles.tileValue}>{formatCurrency(totalYield)}</Text>
            <Text style={styles.tileLabel}>{t('portfolio_annualYield')}</Text>
          </View>
          <View style={styles.tile}>
            <ArrowUp size={22} color={totalPnl >= 0 ? '#34C759' : '#FF3B30'} />
            <Text style={[styles.tileValue, { color: totalPnl >= 0 ? '#34C759' : '#FF3B30' }]}>
              {totalPnl >= 0 ? '+' : ''}{formatCurrency(totalPnl)}
            </Text>
            <Text style={styles.tileLabel}>{t('portfolio_totalPnl') ?? 'Total P&L'}</Text>
          </View>
          <View style={styles.tile}>
            <Layers size={22} color="#FF7A5A" />
            <Text style={styles.tileValue}>{fragments.length}</Text>
            <Text style={styles.tileLabel}>{t('common_assets') ?? 'Assets'}</Text>
          </View>
        </View>

        {/* 2-column asset grid */}
        <View style={styles.grid}>
          {fragments.map((fragment: any) => {
            if (!fragment.asset) return null;

            const livePrice = getLivePrice(fragment.asset_id ?? fragment.asset?.id ?? '');
            const price = livePrice ?? fragment.asset.fragment_price ?? 0;
            const currentValue = fragment.fragments_owned * price;
            const purchaseValue =
              fragment.fragments_owned * fragment.purchase_price_avg;
            const roi = purchaseValue ? ((currentValue - purchaseValue) / purchaseValue) * 100 : 0;
            const isPositive = roi >= 0;
            const pnlDollar = currentValue - purchaseValue;

            const imageUrlLower = (fragment.asset?.image_url ?? '').toLowerCase();
            const is3D = imageUrlLower.endsWith('.obj') || imageUrlLower.endsWith('.glb') || imageUrlLower.endsWith('.gltf');
            const viewerFormat = imageUrlLower.endsWith('.glb') || imageUrlLower.endsWith('.gltf') ? 'glb' : 'obj';
            const viewerUrl = is3D ? assetViewerUrl(fragment.asset.id, viewerFormat) : '';

            return (
              <TouchableOpacity
                key={fragment.id}
                style={styles.gridCard}
                onPress={() => router.push(`/asset/${fragment.asset.id}`)}
                activeOpacity={0.88}
              >
                <View style={[styles.gridImageWrap, { height: TILE_IMAGE_H }]}>
                  {is3D && viewerUrl ? (
                    <View style={[styles.gridImageBox, { height: TILE_IMAGE_H }]}>
                      <AssetViewerWebView
                        viewerUrl={viewerUrl}
                        style={[styles.gridImage, { height: TILE_IMAGE_H }]}
                        showFullscreenButton={false}
                      />
                    </View>
                  ) : (
                    <Image
                      source={{ uri: assetDisplayImageUrl(fragment.asset?.image_url) }}
                      style={[styles.gridImage, { height: TILE_IMAGE_H }]}
                      resizeMode="cover"
                    />
                  )}
                </View>
                <View style={styles.gridFooter}>
                  <Text style={styles.gridName} numberOfLines={1}>
                    {fragment.asset.name}
                  </Text>
                  <Text style={styles.gridCost}>{t('portfolio_costBasis') ?? 'Cost'}: {formatCurrency(purchaseValue)}</Text>
                  <View style={styles.gridRow}>
                    <Text style={styles.gridValue}>{formatCurrency(currentValue)}</Text>
                    <View style={[styles.roiDot, isPositive ? styles.roiDotUp : styles.roiDotDown]}>
                      {isPositive ? <ArrowUp size={10} color="#34C759" /> : <ArrowDown size={10} color="#FF3B30" />}
                      <Text style={[styles.roiDotText, { color: isPositive ? '#34C759' : '#FF3B30' }]}>
                        {formatPercent(roi, { signed: true })}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.gridPnl, { color: isPositive ? '#34C759' : '#FF3B30' }]}>
                    {t('portfolio_pnl') ?? 'P&L'}: {pnlDollar >= 0 ? '+' : ''}{formatCurrency(pnlDollar)}
                  </Text>
                  <View style={styles.dripRow} onStartShouldSetResponder={() => true}>
                    <Text style={styles.dripLabel}>DRIP</Text>
                    <Switch
                      value={!!(fragment as any).drip_enabled}
                      onValueChange={async (enabled) => {
                        try {
                          await portfolio.setDrip(String(fragment.asset_id ?? fragment.asset?.id ?? ''), enabled);
                          setFragments((prev) =>
                            prev.map((f) =>
                              String(f.asset_id ?? f.asset?.id) === String(fragment.asset_id ?? fragment.asset?.id)
                                ? { ...f, drip_enabled: enabled }
                                : f
                            )
                          );
                        } catch {
                          Alert.alert(t('common_error') ?? 'Error', t('common_tryAgain') ?? 'Could not update DRIP.');
                        }
                      }}
                      trackColor={{ false: '#E5E5E5', true: '#FF7A5A' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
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
    paddingBottom: 120,
  },
  emptyScrollContent: {
    flexGrow: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  loadingLabel: {
    fontSize: 15,
    color: '#6F6F6F',
    fontWeight: '500',
  },
  header: {
    paddingTop: 52,
    paddingHorizontal: PAD,
    marginBottom: 16,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#1F1F1F',
  },
  heroWrap: {
    paddingHorizontal: PAD,
    marginBottom: 16,
  },
  heroCard: {
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 24,
    overflow: 'hidden',
    shadowColor: '#FF7A5A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 8,
  },
  heroLabel: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.9)',
    fontWeight: '600',
    marginBottom: 6,
  },
  heroValue: {
    fontSize: 34,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
    marginBottom: 8,
  },
  heroPnlRow: {
    marginBottom: 8,
  },
  heroPnl: {
    fontSize: 13,
    fontWeight: '700',
  },
  heroPnlUp: {
    color: 'rgba(255,255,255,0.95)',
  },
  heroPnlDown: {
    color: 'rgba(255,255,255,0.85)',
  },
  heroYield: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
    fontWeight: '600',
  },
  bentoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: PAD,
    marginBottom: 20,
    gap: GAP,
  },
  tile: {
    width: '48%',
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  tileValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FF7A5A',
    marginTop: 8,
    marginBottom: 2,
  },
  tileLabel: {
    fontSize: 10,
    color: '#6F6F6F',
    fontWeight: '500',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: PAD,
    gap: GAP,
  },
  gridCard: {
    width: TILE_SIZE,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  gridImageWrap: {
    width: '100%',
    backgroundColor: '#F2F3F5',
  },
  gridImageBox: {
    width: '100%',
    backgroundColor: '#0d0d0d',
  },
  gridImage: {
    width: '100%',
    resizeMode: 'cover',
  },
  gridFooter: {
    padding: 12,
  },
  gridName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 6,
  },
  gridRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  gridCost: {
    fontSize: 10,
    color: '#6F6F6F',
    marginBottom: 4,
    fontWeight: '500',
  },
  gridValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FF7A5A',
    flex: 1,
  },
  gridPnl: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  dripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  dripLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6F6F6F',
  },
  roiDot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
  },
  roiDotUp: {
    backgroundColor: 'rgba(52, 199, 89, 0.12)',
  },
  roiDotDown: {
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
  },
  roiDotText: {
    fontSize: 11,
    fontWeight: '700',
  },
  emptyState: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 48,
    alignItems: 'center',
  },
  emptyIconWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(255, 122, 90, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 15,
    color: '#6F6F6F',
    textAlign: 'center',
    marginBottom: 32,
    fontWeight: '500',
    lineHeight: 22,
  },
  emptyButton: {
    borderRadius: 26,
    overflow: 'hidden',
    width: '100%',
    maxWidth: 280,
    shadowColor: '#FF7A5A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  buttonGradient: {
    paddingVertical: 18,
    paddingHorizontal: 28,
    alignItems: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
