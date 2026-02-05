import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Dimensions,
  useWindowDimensions,
  Modal,
  TextInput,
  Switch,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useGlobalSearchParams, useRouter } from 'expo-router';
import { assets, trade, portfolio, watchlist, priceAlerts, assetDisplayImageUrl, assetViewerUrl } from '@/lib/api';
import { aprPercentToApyPercent } from '@/lib/finance';
import {
  formatCurrency,
  formatFragmentPrice,
  formatPercent,
  formatCount,
  buyTotal,
  sellNet,
  TRADE_FEE_RATE,
} from '@/lib/format';
import type { Asset, UserFragment } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { useDividend } from '@/contexts/DividendContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useRealTime } from '@/contexts/RealTimeContext';
import { ArrowLeft, Heart, TrendingUp, DollarSign, Package, BarChart3, Info, Minus, Plus, Bell, LineChart, Users } from 'lucide-react-native';
import TradingViewChart from '@/components/TradingViewChart';
import AssetViewerWebView from '@/components/AssetViewerWebView';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

function parseId(param: string | string[] | undefined): string | undefined {
  if (param == null) return undefined;
  return typeof param === 'string' ? param : Array.isArray(param) ? param[0] : undefined;
}

export default function AssetDetail() {
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const local = useLocalSearchParams<{ id?: string | string[] }>();
  const global = useGlobalSearchParams<{ id?: string | string[] }>();
  const id = parseId(local.id) ?? parseId(global.id);
  const router = useRouter();
  const { user, profile, refreshProfile, isGuest } = useAuth();
  const { streamingBalance } = useDividend();
  const { t } = useLanguage();
  const { getLivePrice, getLivePriceHistory } = useRealTime();
  const [asset, setAsset] = useState<Asset | null>(null);
  const [userFragment, setUserFragment] = useState<UserFragment | null>(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [sellQuantity, setSellQuantity] = useState(1);
  const [processing, setProcessing] = useState(false);
  const [selling, setSelling] = useState(false);
  const [actionMode, setActionMode] = useState<'buy' | 'sell'>('buy');
  const [isFavorite, setIsFavorite] = useState(false);
  const [showFullDescription, setShowFullDescription] = useState(false);
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [alertTargetPrice, setAlertTargetPrice] = useState('');
  const [alertDirection, setAlertDirection] = useState<'above' | 'below'>('above');
  const [alertSubmitting, setAlertSubmitting] = useState(false);
  const [holders, setHolders] = useState<Array<{ wallet_address: string; fragment_count: number }>>([]);
  const [showHoldersModal, setShowHoldersModal] = useState(false);

  useEffect(() => {
    fetchAssetData();
  }, [id]);

  useEffect(() => {
    const owned = userFragment?.fragments_owned ?? 0;
    if (owned === 0) setActionMode('buy');
    else if (sellQuantity > owned) setSellQuantity(owned);
  }, [userFragment?.fragments_owned]);

  const fetchAssetData = async () => {
    const sid = id == null ? '' : String(id).trim();
    if (!sid) {
      setAsset(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const assetData = await assets.details(sid);
      setAsset(assetData);
    } catch {
      try {
        const list = await assets.all();
        const found = (list || []).find((a: { id?: string }) => String(a?.id) === sid) as Asset | undefined;
        if (found) setAsset(found);
        else setAsset(null);
      } catch {
        setAsset(null);
      }
    }
    try {
      if (user && !isGuest) {
        const fragments = await portfolio.fragments();
        const frag = (fragments || []).find((f: any) => String(f.asset_id) === sid);
        setUserFragment(frag ? (frag as UserFragment) : null);
        const fav = await watchlist.check(sid);
        setIsFavorite(fav?.is_favorite ?? false);
      } else {
        setUserFragment(null);
        setIsFavorite(false);
      }
    } catch {
      setUserFragment(null);
      setIsFavorite(false);
    }
    try {
      if (sid) {
        const list = await assets.holders(sid);
        setHolders(Array.isArray(list) ? list : []);
      } else {
        setHolders([]);
      }
    } catch {
      setHolders([]);
    }
    setLoading(false);
  };

  const toggleFavorite = async () => {
    if (!id || isGuest) return;
    const sid = String(id).trim();
    try {
      if (isFavorite) {
        await watchlist.remove(sid);
        setIsFavorite(false);
      } else {
        await watchlist.add(sid);
        setIsFavorite(true);
      }
    } catch {
      // keep current state on error
    }
  };

  const openAlertModal = () => {
    setAlertTargetPrice(String(effectivePrice ?? 0));
    setAlertDirection('above');
    setShowAlertModal(true);
  };

  const submitPriceAlert = async () => {
    if (!asset || !id || isGuest) return;
    const num = parseFloat(alertTargetPrice.replace(/,/g, '.'));
    if (Number.isNaN(num) || num <= 0) {
      Alert.alert(t('alerts_error'), t('priceAlerts_invalidPrice') ?? 'Enter a valid target price.');
      return;
    }
    setAlertSubmitting(true);
    try {
      await priceAlerts.create(String(id), num, alertDirection);
      setShowAlertModal(false);
      Alert.alert(t('alerts_success'), t('priceAlerts_createdSuccess') ?? 'Price alert created.');
    } catch (err: any) {
      Alert.alert(t('alerts_error'), err?.message ?? (t('alerts_error') ?? 'Failed to create alert'));
    }
    setAlertSubmitting(false);
  };

  const handleBuy = async () => {
    if (!asset || !profile || isGuest) return;

    if (quantity <= 0) {
      Alert.alert('Error', 'Please select at least 1 fragment');
      return;
    }

    if (quantity > asset.available_fragments) {
      Alert.alert('Error', 'Not enough fragments available');
      return;
    }

    const { total } = buyTotal(quantity, effectivePrice);
    if (total > streamingBalance) {
      Alert.alert('Error', 'Insufficient balance');
      return;
    }

    setProcessing(true);
    try {
      await trade.buy(asset.id, quantity);
      Alert.alert('Success', `Purchased ${quantity} fragments!`);
      setQuantity(1);
      await refreshProfile();
      await fetchAssetData();
    } catch (err: any) {
      Alert.alert('Error', err?.message ?? 'Purchase failed');
    }
    setProcessing(false);
  };

  const incrementQuantity = () => {
    if (asset && quantity < asset.available_fragments) {
      setQuantity(quantity + 1);
    }
  };

  const decrementQuantity = () => {
    if (quantity > 1) setQuantity(quantity - 1);
  };

  const maxSell = userFragment?.fragments_owned ?? 0;
  const incrementSellQuantity = () => {
    if (asset && sellQuantity < maxSell) setSellQuantity(sellQuantity + 1);
  };
  const decrementSellQuantity = () => {
    if (sellQuantity > 1) setSellQuantity(sellQuantity - 1);
  };

  const handleSell = async () => {
    if (!asset || !userFragment || isGuest) return;
    if (sellQuantity <= 0 || sellQuantity > maxSell) {
      Alert.alert(t('alerts_error') ?? 'Error', t('asset_selectAtLeastOne') ?? 'Select at least 1 fragment');
      return;
    }
    setSelling(true);
    try {
      await trade.sell(asset.id, sellQuantity);
      Alert.alert(t('alerts_success') ?? 'Success', t('asset_soldSuccess', sellQuantity.toString()) ?? `Sold ${sellQuantity} fragments`);
      setSellQuantity(1);
      if (maxSell === sellQuantity) setActionMode('buy');
      await refreshProfile();
      await fetchAssetData();
    } catch (err: any) {
      Alert.alert(t('alerts_error') ?? 'Error', err?.message ?? 'Sell failed');
    }
    setSelling(false);
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#FF7A5A" />
        </View>
      </View>
    );
  }

  if (!asset) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.errorText}>{t('asset_notFound')}</Text>
        </View>
      </View>
    );
  }

  const livePrice = getLivePrice(asset.id);
  const effectivePrice = livePrice ?? asset.fragment_price ?? 0;
  const liveHistory = getLivePriceHistory(asset.id);
  const priceHistoryForChart = (() => {
    const toMs = (ts: string | number | undefined): number => {
      if (ts == null) return 0;
      if (typeof ts === 'number') return ts < 1e12 ? ts * 1000 : ts;
      const d = new Date(ts).getTime();
      return Number.isNaN(d) ? 0 : d;
    };
    const staticHistory = (asset.price_history ?? []).map((p) => ({
      price: p.price,
      timestamp: p.timestamp,
    }));
    if (liveHistory.length === 0) return staticHistory;
    const byTime = new Map<number, { price: number; timestamp: string }>();
    staticHistory.forEach((p) => byTime.set(toMs(p.timestamp), { price: p.price, timestamp: p.timestamp }));
    liveHistory.forEach((p) =>
      byTime.set(p.timestamp, { price: p.price, timestamp: new Date(p.timestamp).toISOString() })
    );
    let merged = Array.from(byTime.values()).sort((a, b) => toMs(a.timestamp) - toMs(b.timestamp));
    if (liveHistory.length > 0 && staticHistory.length === 0 && merged.length > 0) {
      const firstTs = toMs(merged[0].timestamp);
      const initialPrice = asset.fragment_price ?? merged[0].price;
      merged = [
        { price: initialPrice, timestamp: new Date(firstTs - 60000).toISOString() },
        ...merged,
      ];
    }
    return merged;
  })();
  const hasPriceHistory = priceHistoryForChart.length > 0;
  const buyBreakdown = buyTotal(quantity, effectivePrice);
  const sellBreakdown = sellNet(sellQuantity, effectivePrice);
  const canSell = !!userFragment && maxSell > 0;

  const imageUrlLower = (asset.image_url ?? '').toLowerCase();
  const is3D = imageUrlLower.endsWith('.obj') || imageUrlLower.endsWith('.glb') || imageUrlLower.endsWith('.gltf');
  const viewerFormat = imageUrlLower.endsWith('.glb') || imageUrlLower.endsWith('.gltf') ? 'glb' : 'obj';
  const viewerUrl = is3D ? assetViewerUrl(asset.id, viewerFormat) : '';

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerButton} onPress={() => router.back()} activeOpacity={0.8}>
          <ArrowLeft size={24} color="#1F1F1F" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{asset.name}</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.headerButton}
            onPress={() => setShowHoldersModal(true)}
            activeOpacity={0.8}
          >
            <Users size={24} color="#1F1F1F" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerButton}
            onPress={() => router.push(`/asset/${String(asset.id)}/trading`)}
            activeOpacity={0.8}
          >
            <LineChart size={24} color="#1F1F1F" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerButton}
            onPress={toggleFavorite}
            activeOpacity={0.8}
          >
            <Heart size={24} color={isFavorite ? '#FF7A5A' : '#1F1F1F'} fill={isFavorite ? '#FF7A5A' : 'transparent'} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Main Visual Section - Image or 3D WebView (fixed height so rotating model doesn't scroll the page) */}
        <View style={styles.visualSection} collapsable={false}>
          <View style={styles.imageContainer} pointerEvents="box-none">
            {is3D && viewerUrl ? (
              <AssetViewerWebView
                viewerUrl={viewerUrl}
                style={styles.modelViewer}
                showFullscreenButton
              />
            ) : (
              <Image source={{ uri: assetDisplayImageUrl(asset.image_url) }} style={styles.assetImage} />
            )}
          </View>
        </View>

        {/* Quick Stats Bar */}
        <View style={styles.statsBar}>
          <View style={styles.statItem}>
            <DollarSign size={16} color="#6366f1" />
            <Text style={styles.statValue}>{formatFragmentPrice(effectivePrice)}</Text>
            <Text style={styles.statLabel}>Price</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <TrendingUp size={16} color="#34C759" />
            <Text style={styles.statValue}>{formatPercent(aprPercentToApyPercent(asset.current_yield_percent ?? 0))}</Text>
            <Text style={styles.statLabel}>Yield (APY)</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Package size={16} color="#FF7A5A" />
            <Text style={styles.statValue}>{formatCount(asset.available_fragments)}</Text>
            <Text style={styles.statLabel}>Available</Text>
          </View>
        </View>

        {/* Price chart – visible when we have history (responsive width/height) */}
        {hasPriceHistory && (
          <View style={styles.priceChartCard}>
            <View style={styles.priceChartCardHeader}>
              <BarChart3 size={22} color="#6366f1" />
              <Text style={styles.priceChartCardTitle}>Price movement</Text>
            </View>
            <TradingViewChart
              data={priceHistoryForChart}
              currentPrice={effectivePrice}
              assetPrice={asset.total_value}
              height={Math.min(280, winHeight * 0.28)}
            />
          </View>
        )}

        {/* Asset Info Card */}
        <View style={styles.infoCard}>
          <View style={styles.infoHeader}>
            <Info size={20} color="#1F1F1F" />
            <Text style={styles.infoTitle}>Asset Information</Text>
          </View>
          <Text style={styles.description} numberOfLines={showFullDescription ? undefined : 4}>
            {asset.description || 'No description available.'}
          </Text>
          {asset.description && asset.description.length > 150 && (
            <TouchableOpacity onPress={() => setShowFullDescription(!showFullDescription)} activeOpacity={0.7}>
              <Text style={styles.readMore}>{showFullDescription ? 'Show less' : 'Read more'}</Text>
            </TouchableOpacity>
          )}

          <View style={styles.detailsGrid}>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Total Value</Text>
              <Text style={styles.detailValue}>{formatCurrency(asset.total_value)}</Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Total Fragments</Text>
              <Text style={styles.detailValue}>{formatCount(asset.total_fragments)}</Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Base Yield</Text>
              <Text style={styles.detailValue}>{formatPercent(aprPercentToApyPercent(asset.base_yield_percent ?? 0))} APY</Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Category</Text>
              <Text style={styles.detailValue}>{asset.category || 'Digital'}</Text>
            </View>
          </View>
        </View>

        {/* Your Holdings */}
        {userFragment && (
          <View style={styles.infoCard}>
            <View style={styles.infoHeader}>
              <Package size={20} color="#1F1F1F" />
              <Text style={styles.infoTitle}>Your Holdings</Text>
            </View>
            <View style={styles.holdingsGrid}>
              <View style={styles.holdingItem}>
                <Text style={styles.holdingLabel}>Fragments Owned</Text>
                <Text style={styles.holdingValue}>{formatCount(userFragment.fragments_owned)}</Text>
              </View>
              <View style={styles.holdingItem}>
                <Text style={styles.holdingLabel}>Current Value</Text>
                <Text style={styles.holdingValue}>
                  {formatCurrency(userFragment.fragments_owned * effectivePrice)}
                </Text>
              </View>
              <View style={styles.holdingItem}>
                <Text style={styles.holdingLabel}>Avg. Purchase</Text>
                <Text style={styles.holdingValue}>{formatFragmentPrice(userFragment.purchase_price_avg)}</Text>
              </View>
            </View>
            <View style={styles.dripRow}>
              <View style={styles.dripTextWrap}>
                <Text style={styles.dripLabel}>Dividend Reinvestment (DRIP)</Text>
                <Text style={styles.dripHint}>Auto-reinvest dividends into this asset</Text>
              </View>
              <Switch
                value={userFragment.drip_enabled ?? false}
                onValueChange={async (enabled) => {
                  if (!id || isGuest) return;
                  try {
                    await portfolio.setDrip(String(id).trim(), enabled);
                    setUserFragment((prev) => (prev ? { ...prev, drip_enabled: enabled } : null));
                  } catch {
                    Alert.alert(t('common_error') ?? 'Error', t('common_tryAgain') ?? 'Could not update DRIP. Try again.');
                  }
                }}
                trackColor={{ false: '#E5E5E5', true: '#FF7A5A' }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>
        )}

        {/* Buy / Sell Tabs & Quantity */}
        <View style={styles.infoCard}>
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.actionTab, actionMode === 'buy' && styles.actionTabActive]}
              onPress={() => setActionMode('buy')}
              activeOpacity={0.8}
            >
              <Text style={[styles.actionTabText, actionMode === 'buy' && styles.actionTabTextActive]}>{t('asset_buy')}</Text>
            </TouchableOpacity>
            {canSell && (
              <TouchableOpacity
                style={[styles.actionTab, actionMode === 'sell' && styles.actionTabActive]}
                onPress={() => setActionMode('sell')}
                activeOpacity={0.8}
              >
                <Text style={[styles.actionTabText, actionMode === 'sell' && styles.actionTabTextActive]}>{t('asset_sell')}</Text>
              </TouchableOpacity>
            )}
          </View>

          {actionMode === 'buy' ? (
            <>
              <Text style={styles.sectionTitle}>{t('asset_selectQuantity') ?? 'Select Quantity'}</Text>
              <View style={styles.quantityContainer}>
                <TouchableOpacity
                  style={[styles.quantityButton, quantity === 1 && styles.quantityButtonDisabled]}
                  onPress={decrementQuantity}
                  activeOpacity={0.7}
                  disabled={quantity === 1}
                >
                  <Minus size={20} color={quantity === 1 ? '#C0C0C0' : '#1F1F1F'} />
                </TouchableOpacity>
                <View style={styles.quantityDisplay}>
                  <Text style={styles.quantityNumber}>{quantity}</Text>
                  <Text style={styles.quantityLabel}>fragments</Text>
                </View>
                <TouchableOpacity
                  style={[styles.quantityButton, quantity >= asset.available_fragments && styles.quantityButtonDisabled]}
                  onPress={incrementQuantity}
                  activeOpacity={0.7}
                  disabled={quantity >= asset.available_fragments}
                >
                  <Plus size={20} color={quantity >= asset.available_fragments ? '#C0C0C0' : '#1F1F1F'} />
                </TouchableOpacity>
              </View>
              <View style={styles.priceBreakdown}>
                <View style={styles.priceRow}>
                  <Text style={styles.priceLabel}>Subtotal</Text>
                  <Text style={styles.priceAmount}>{formatCurrency(buyBreakdown.subtotal)}</Text>
                </View>
                <View style={styles.priceRow}>
                  <Text style={styles.priceLabel}>{t('asset_fee')} ({formatPercent(TRADE_FEE_RATE * 100, { decimals: 1 })})</Text>
                  <Text style={styles.priceAmount}>{formatCurrency(buyBreakdown.fee)}</Text>
                </View>
                <View style={[styles.priceRow, styles.priceRowTotal]}>
                  <Text style={styles.priceLabelTotal}>Total</Text>
                  <Text style={styles.priceAmountTotal}>{formatCurrency(buyBreakdown.total)}</Text>
                </View>
              </View>
            </>
          ) : canSell ? (
            <>
              <Text style={styles.sectionTitle}>{t('asset_sellQuantity') ?? 'Sell Quantity'}</Text>
              <View style={styles.quantityContainer}>
                <TouchableOpacity
                  style={[styles.quantityButton, sellQuantity === 1 && styles.quantityButtonDisabled]}
                  onPress={decrementSellQuantity}
                  activeOpacity={0.7}
                  disabled={sellQuantity === 1}
                >
                  <Minus size={20} color={sellQuantity === 1 ? '#C0C0C0' : '#1F1F1F'} />
                </TouchableOpacity>
                <View style={styles.quantityDisplay}>
                  <Text style={styles.quantityNumber}>{sellQuantity}</Text>
                  <Text style={styles.quantityLabel}>fragments</Text>
                </View>
                <TouchableOpacity
                  style={[styles.quantityButton, sellQuantity >= maxSell && styles.quantityButtonDisabled]}
                  onPress={incrementSellQuantity}
                  activeOpacity={0.7}
                  disabled={sellQuantity >= maxSell}
                >
                  <Plus size={20} color={sellQuantity >= maxSell ? '#C0C0C0' : '#1F1F1F'} />
                </TouchableOpacity>
              </View>
              <View style={styles.priceBreakdown}>
                <View style={styles.priceRow}>
                  <Text style={styles.priceLabel}>Gross</Text>
                  <Text style={styles.priceAmount}>{formatCurrency(sellBreakdown.subtotal)}</Text>
                </View>
                <View style={styles.priceRow}>
                  <Text style={styles.priceLabel}>{t('asset_fee')} ({formatPercent(TRADE_FEE_RATE * 100, { decimals: 1 })})</Text>
                  <Text style={styles.priceAmount}>{formatCurrency(sellBreakdown.fee)}</Text>
                </View>
                <View style={[styles.priceRow, styles.priceRowTotal]}>
                  <Text style={styles.priceLabelTotal}>Net proceeds</Text>
                  <Text style={[styles.priceAmountTotal, { color: '#34C759' }]}>{formatCurrency(sellBreakdown.net)}</Text>
                </View>
              </View>
            </>
          ) : null}
        </View>

        {/* Set price alert (logged-in only) */}
        {user && !isGuest && asset && (
          <TouchableOpacity style={styles.alertButton} onPress={openAlertModal} activeOpacity={0.8}>
            <Bell size={20} color="#FF7A5A" />
            <Text style={styles.alertButtonText}>{t('asset_setPriceAlert') ?? 'Set price alert'}</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Price alert modal */}
      <Modal visible={showAlertModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('priceAlerts_create') ?? 'Create price alert'}</Text>
            <Text style={styles.modalSubtitle}>{asset?.name}</Text>
            <TextInput
              style={styles.modalInput}
              placeholder={t('priceAlerts_targetPrice') ?? 'Target price'}
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
              value={alertTargetPrice}
              onChangeText={setAlertTargetPrice}
            />
            <View style={styles.modalDirectionRow}>
              <TouchableOpacity
                style={[styles.modalDirectionBtn, alertDirection === 'above' && styles.modalDirectionBtnActive]}
                onPress={() => setAlertDirection('above')}
                activeOpacity={0.8}
              >
                <Text style={[styles.modalDirectionText, alertDirection === 'above' && styles.modalDirectionTextActive]}>
                  {t('priceAlerts_above') ?? 'Above'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalDirectionBtn, alertDirection === 'below' && styles.modalDirectionBtnActive]}
                onPress={() => setAlertDirection('below')}
                activeOpacity={0.8}
              >
                <Text style={[styles.modalDirectionText, alertDirection === 'below' && styles.modalDirectionTextActive]}>
                  {t('priceAlerts_below') ?? 'Below'}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowAlertModal(false)} activeOpacity={0.8}>
                <Text style={styles.modalCancelText}>{t('alerts_cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitBtn, alertSubmitting && styles.modalSubmitBtnDisabled]}
                onPress={submitPriceAlert}
                disabled={alertSubmitting}
                activeOpacity={0.8}
              >
                <Text style={styles.modalSubmitText}>
                  {alertSubmitting ? (t('common_loading') ?? '...') : (t('priceAlerts_create') ?? 'Create alert')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Holders modal (public keys holding fragments) */}
      <Modal visible={showHoldersModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('asset_holders') ?? 'Holders'}</Text>
            <Text style={styles.modalSubtitle}>{asset?.name}</Text>
            {holders.length === 0 ? (
              <Text style={styles.holdersEmpty}>{t('asset_noHolders') ?? 'No holders yet.'}</Text>
            ) : (
              <ScrollView style={styles.holdersList} nestedScrollEnabled>
                {holders.map((h, i) => (
                  <View key={i} style={styles.holderRow}>
                    <Text style={styles.holderAddress} numberOfLines={1}>
                      {h.wallet_address === 'Anonymous'
                        ? 'Anonymous'
                        : `${h.wallet_address.slice(0, 10)}...${h.wallet_address.slice(-8)}`}
                    </Text>
                    <Text style={styles.holderCount}>{formatCount(h.fragment_count)}</Text>
                  </View>
                ))}
              </ScrollView>
            )}
            <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowHoldersModal(false)} activeOpacity={0.8}>
              <Text style={styles.modalCancelText}>{t('common_cancel') ?? 'Close'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Fixed Bottom Action Bar */}
      <View style={styles.bottomBar}>
        <View style={styles.priceSection}>
          <Text style={styles.totalLabel}>
            {actionMode === 'sell' && canSell ? (t('asset_netProceeds') ?? 'Net') : 'Total'}
          </Text>
          <Text style={styles.totalPrice}>
            {actionMode === 'sell' && canSell ? formatCurrency(sellBreakdown.net) : formatCurrency(buyBreakdown.total)}
          </Text>
        </View>
        {actionMode === 'buy' ? (
          <TouchableOpacity
            style={[styles.buyButton, processing && styles.buyButtonDisabled]}
            onPress={handleBuy}
            disabled={processing || isGuest}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={['#FFB199', '#FF7A5A', '#FF5F6D']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.buyGradient}
            >
              <Text style={styles.buyButtonText}>
                {processing ? t('asset_processing') : isGuest ? t('asset_loginToBuy') : t('asset_buyNow')}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        ) : canSell ? (
          <TouchableOpacity
            style={[styles.sellButton, selling && styles.buyButtonDisabled]}
            onPress={handleSell}
            disabled={selling || isGuest}
            activeOpacity={0.8}
          >
            <Text style={styles.sellButtonText}>
              {selling ? t('asset_processing') : isGuest ? t('asset_loginToBuy') : t('asset_sell')}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F3F5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: 16,
    color: '#6F6F6F',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.06)',
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F2F3F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: '#1F1F1F',
    textAlign: 'center',
    marginHorizontal: 16,
  },
  headerRight: {
    flexDirection: 'row',
    gap: 4,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  visualSection: {
    width: '100%',
    height: SCREEN_HEIGHT * 0.4,
    backgroundColor: '#1a1a2e',
  },
  modelContainer: {
    width: '100%',
    height: '100%',
  },
  modelViewer: {
    width: '100%',
    height: '100%',
  },
  imageContainer: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  assetImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  statsBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: -20,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
    zIndex: 10,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F1F1F',
  },
  statLabel: {
    fontSize: 11,
    color: '#6F6F6F',
    fontWeight: '500',
  },
  statDivider: {
    width: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
    marginHorizontal: 8,
  },
  tabContainer: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
    gap: 6,
  },
  tabActive: {
    backgroundColor: 'rgba(255, 122, 90, 0.1)',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6F6F6F',
  },
  tabTextActive: {
    color: '#FF7A5A',
  },
  contentArea: {
    marginHorizontal: 16,
    marginTop: 16,
    minHeight: 300,
  },
  modelFullContainer: {
    width: '100%',
    height: 300,
    backgroundColor: '#1a1a2e',
    borderRadius: 16,
    overflow: 'hidden',
  },
  modelViewerFull: {
    width: '100%',
    height: '100%',
  },
  chartContainer: {
    marginHorizontal: 16,
    marginTop: 16,
  },
  priceChartCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 20,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    overflow: 'hidden',
    maxWidth: SCREEN_WIDTH - 32,
    width: '100%',
    alignSelf: 'center',
    minWidth: 0,
  },
  priceChartCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  priceChartCardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F1F1F',
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  infoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  infoTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F1F1F',
  },
  description: {
    fontSize: 14,
    lineHeight: 22,
    color: '#6F6F6F',
    marginBottom: 8,
  },
  readMore: {
    fontSize: 14,
    color: '#FF7A5A',
    fontWeight: '600',
    marginTop: 4,
  },
  detailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 16,
    gap: 12,
  },
  detailItem: {
    width: '48%',
    padding: 12,
    backgroundColor: '#F2F3F5',
    borderRadius: 12,
  },
  detailLabel: {
    fontSize: 11,
    color: '#6F6F6F',
    marginBottom: 4,
    fontWeight: '500',
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1F1F1F',
  },
  holdingsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  holdingItem: {
    flex: 1,
    padding: 12,
    backgroundColor: '#F2F3F5',
    borderRadius: 12,
  },
  holdingLabel: {
    fontSize: 11,
    color: '#6F6F6F',
    marginBottom: 4,
    fontWeight: '500',
  },
  holdingValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F1F1F',
  },
  dripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F2F3F5',
  },
  dripTextWrap: { flex: 1, marginRight: 12 },
  dripLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F1F1F',
  },
  dripHint: {
    fontSize: 11,
    color: '#6F6F6F',
    marginTop: 2,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  actionTab: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F2F3F5',
    alignItems: 'center',
  },
  actionTabActive: {
    backgroundColor: 'rgba(255, 122, 90, 0.15)',
  },
  actionTabText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#6F6F6F',
  },
  actionTabTextActive: {
    color: '#FF7A5A',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 16,
  },
  quantityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
    marginBottom: 20,
  },
  quantityButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F2F3F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  quantityButtonDisabled: {
    opacity: 0.5,
  },
  quantityDisplay: {
    alignItems: 'center',
    minWidth: 80,
  },
  quantityNumber: {
    fontSize: 32,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 4,
  },
  quantityLabel: {
    fontSize: 12,
    color: '#6F6F6F',
    fontWeight: '500',
  },
  priceBreakdown: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.06)',
    paddingTop: 16,
    gap: 8,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priceRowTotal: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.1)',
  },
  priceLabel: {
    fontSize: 14,
    color: '#6F6F6F',
  },
  priceAmount: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F1F1F',
  },
  priceLabelTotal: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F1F1F',
  },
  priceAmountTotal: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FF7A5A',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0, 0, 0, 0.06)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 10,
  },
  priceSection: {
    flex: 1,
  },
  totalLabel: {
    fontSize: 12,
    color: '#6F6F6F',
    fontWeight: '500',
    marginBottom: 4,
  },
  totalPrice: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1F1F1F',
  },
  buyButton: {
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#FF7A5A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 8,
    marginLeft: 16,
  },
  buyButtonDisabled: {
    opacity: 0.6,
  },
  buyGradient: {
    paddingVertical: 16,
    paddingHorizontal: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sellButton: {
    marginLeft: 16,
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 24,
    backgroundColor: '#34C759',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#34C759',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  sellButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  alertButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    paddingVertical: 14,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(255, 122, 90, 0.12)',
    borderRadius: 16,
  },
  alertButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FF7A5A',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#6F6F6F',
    marginBottom: 20,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#1F1F1F',
    marginBottom: 16,
  },
  modalDirectionRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  modalDirectionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F2F3F5',
    alignItems: 'center',
  },
  modalDirectionBtnActive: {
    backgroundColor: 'rgba(255, 122, 90, 0.2)',
  },
  modalDirectionText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#6F6F6F',
  },
  modalDirectionTextActive: {
    color: '#FF7A5A',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#F2F3F5',
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#6F6F6F',
  },
  modalSubmitBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#FF7A5A',
    alignItems: 'center',
  },
  modalSubmitBtnDisabled: {
    opacity: 0.6,
  },
  modalSubmitText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  holdersList: {
    maxHeight: 280,
    marginBottom: 16,
  },
  holderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  holderAddress: {
    fontSize: 13,
    color: '#1F1F1F',
    flex: 1,
    marginRight: 8,
  },
  holderCount: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6366f1',
  },
  holdersEmpty: {
    fontSize: 15,
    color: '#6F6F6F',
    marginVertical: 16,
    textAlign: 'center',
  },
});
