import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  TextInput,
  RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { assets as apiAssets, assetDisplayImageUrl, assetViewerUrl } from '@/lib/api';
import { aprPercentToApyPercent } from '@/lib/finance';
import { formatCurrency, formatPercent, formatCount } from '@/lib/format';
import type { Asset } from '@/types/database';
import { useRouter } from 'expo-router';
import { useLanguage } from '@/contexts/LanguageContext';
import { useRealTime } from '@/contexts/RealTimeContext';
import { TrendingUp, Search, SlidersHorizontal, ChevronDown } from 'lucide-react-native';
import AssetViewerWebView from '@/components/AssetViewerWebView';

const SORT_OPTIONS = [
  { key: '', labelKey: 'marketplace_sort_default' },
  { key: 'price_asc', labelKey: 'marketplace_sort_price_asc' },
  { key: 'price_desc', labelKey: 'marketplace_sort_price_desc' },
  { key: 'yield_desc', labelKey: 'marketplace_sort_yield_desc' },
  { key: 'yield_asc', labelKey: 'marketplace_sort_yield_asc' },
  { key: 'name_asc', labelKey: 'marketplace_sort_name_asc' },
] as const;
const CATEGORIES = [{ key: '', labelKey: 'marketplace_category_all' }, { key: 'digital', labelKey: 'marketplace_category_digital' }];

const { width } = Dimensions.get('window');
const COLUMN_GAP = 12;
const CARD_WIDTH = (width - 48 - COLUMN_GAP) / 2;

const getRandomHeight = () => {
  const heights = [200, 240, 280, 320, 260, 300];
  return heights[Math.floor(Math.random() * heights.length)];
};

export default function Marketplace() {
  const { t } = useLanguage();
  const { getLivePrice } = useRealTime();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [columnHeights, setColumnHeights] = useState<{ [key: string]: number }>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [searchDebounced, setSearchDebounced] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const timer = setTimeout(() => setSearchDebounced(searchQuery.trim()), 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchAssets = useCallback(async () => {
    setLoading(true);
    try {
      const params: { search?: string; category?: string; sort?: string } = {};
      if (searchDebounced) params.search = searchDebounced;
      if (category) params.category = category;
      if (sort) params.sort = sort;
      const data = await apiAssets.all(params);
      const list = (data ?? []) as Asset[];
      setAssets(list);
      const heights: { [key: string]: number } = {};
      list.forEach((a) => { heights[a.id] = getRandomHeight(); });
      setColumnHeights(heights);
    } catch {
      setAssets([]);
    }
    setLoading(false);
  }, [searchDebounced, category, sort]);

  useEffect(() => {
    fetchAssets();
  }, [fetchAssets]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchAssets();
    setRefreshing(false);
  };

  const handleAssetPress = (assetId: string | number) => {
    router.push(`/asset/${String(assetId)}`);
  };

  const renderMasonryLayout = () => {
    const leftColumn: Asset[] = [];
    const rightColumn: Asset[] = [];
    let leftHeight = 0;
    let rightHeight = 0;

    assets.forEach((asset) => {
      const itemHeight = columnHeights[asset.id] || 250;

      if (leftHeight <= rightHeight) {
        leftColumn.push(asset);
        leftHeight += itemHeight + 12;
      } else {
        rightColumn.push(asset);
        rightHeight += itemHeight + 12;
      }
    });

    return (
      <View style={styles.masonry}>
        <View style={styles.column}>
          {leftColumn.map((asset) => renderAssetCard(asset))}
        </View>
        <View style={styles.column}>
          {rightColumn.map((asset) => renderAssetCard(asset))}
        </View>
      </View>
    );
  };

  const renderAssetCard = (asset: Asset) => {
    const imageHeight = columnHeights[asset.id] || 250;
    const imageUrlLower = (asset.image_url ?? '').toLowerCase();
    const is3D = imageUrlLower.endsWith('.obj') || imageUrlLower.endsWith('.glb') || imageUrlLower.endsWith('.gltf');
    const viewerFormat = imageUrlLower.endsWith('.glb') || imageUrlLower.endsWith('.gltf') ? 'glb' : 'obj';
    const viewerUrl = is3D ? assetViewerUrl(asset.id, viewerFormat) : '';
    const livePrice = getLivePrice(asset.id);
    const fragmentPrice = livePrice ?? asset.fragment_price ?? 0;

    return (
      <TouchableOpacity
        key={asset.id}
        style={[styles.assetCard, { marginBottom: 12 }]}
        onPress={() => handleAssetPress(asset.id)}
        activeOpacity={0.9}
      >
        <View style={[styles.imageContainer, { height: imageHeight }]}>
          {is3D && viewerUrl ? (
            <AssetViewerWebView
              viewerUrl={viewerUrl}
              style={styles.modelViewer}
              showFullscreenButton={false}
            />
          ) : (
            <Image source={{ uri: assetDisplayImageUrl(asset.image_url) }} style={styles.assetImage} />
          )}
          <LinearGradient
            colors={['transparent', 'rgba(0, 0, 0, 0.5)']}
            style={styles.imageGradient}
          />
          <View style={styles.yieldBadgeOverlay}>
            <TrendingUp size={10} color="#FFFFFF" />
            <Text style={styles.yieldTextOverlay}>{formatPercent(aprPercentToApyPercent(asset.current_yield_percent ?? 0), { decimals: 1 })}</Text>
          </View>
        </View>

        <View style={styles.assetInfo}>
          <Text style={styles.assetName} numberOfLines={2}>
            {asset.name}
          </Text>
          <Text style={styles.assetValue}>
            {formatCurrency(asset.total_value, { minDecimals: 0, maxDecimals: 0 })}
          </Text>

          <View style={styles.fragmentInfo}>
            <Text style={styles.fragmentPrice}>
              {formatCurrency(fragmentPrice, { minDecimals: 2, maxDecimals: 4 })}{t('common_perFrag')}
            </Text>
          </View>

          <View style={styles.availabilityBar}>
            <View
              style={[
                styles.availabilityFill,
                {
                  width: `${(asset.available_fragments / asset.total_fragments) * 100}%`,
                },
              ]}
            />
          </View>
          <Text style={styles.availabilityText}>
            {formatCount(asset.available_fragments)} {t('common_left')}
          </Text>
        </View>
      </TouchableOpacity>
    );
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

  const currentSortLabel = SORT_OPTIONS.find((o) => o.key === sort)?.labelKey
    ? t(SORT_OPTIONS.find((o) => o.key === sort)!.labelKey)
    : t('marketplace_sort_default');

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#FF7A5A']} tintColor="#FF7A5A" />}
      >
        <View style={styles.header}>
          <Text style={styles.title}>{t('marketplace_title')}</Text>
          <Text style={styles.subtitle}>{t('marketplace_subtitle')}</Text>
        </View>

        <View style={styles.searchRow}>
          <View style={styles.searchWrap}>
            <Search size={18} color="#6F6F6F" />
            <TextInput
              style={styles.searchInput}
              placeholder={t('marketplace_searchPlaceholder') ?? 'Search by name...'}
              placeholderTextColor="#9CA3AF"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        </View>

        <View style={styles.filterRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
            {CATEGORIES.map((c) => (
              <TouchableOpacity
                key={c.key || 'all'}
                style={[styles.chip, category === c.key && styles.chipActive]}
                onPress={() => setCategory(c.key)}
                activeOpacity={0.8}
              >
                <Text style={[styles.chipText, category === c.key && styles.chipTextActive]}>
                  {t(c.labelKey)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TouchableOpacity
            style={styles.sortButton}
            onPress={() => setSortMenuOpen(!sortMenuOpen)}
            activeOpacity={0.8}
          >
            <SlidersHorizontal size={16} color="#FF7A5A" />
            <Text style={styles.sortButtonText}>{currentSortLabel}</Text>
            <ChevronDown size={14} color="#6F6F6F" />
          </TouchableOpacity>
        </View>

        {sortMenuOpen && (
          <View style={styles.sortMenu}>
            {SORT_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.key || 'default'}
                style={[styles.sortOption, sort === opt.key && styles.sortOptionActive]}
                onPress={() => { setSort(opt.key); setSortMenuOpen(false); }}
                activeOpacity={0.7}
              >
                <Text style={[styles.sortOptionText, sort === opt.key && styles.sortOptionTextActive]}>
                  {t(opt.labelKey)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {renderMasonryLayout()}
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    paddingTop: 60,
    paddingHorizontal: 24,
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#6F6F6F',
    fontWeight: '500',
  },
  masonry: {
    flexDirection: 'row',
    paddingHorizontal: 24,
    gap: COLUMN_GAP,
  },
  column: {
    flex: 1,
  },
  assetCard: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 15,
    elevation: 4,
  },
  imageContainer: {
    position: 'relative',
    width: '100%',
  },
  modelViewer: {
    width: '100%',
    height: '100%',
  },
  assetImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  imageGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 100,
  },
  yieldBadgeOverlay: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 122, 90, 0.95)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  yieldTextOverlay: {
    fontSize: 11,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  assetInfo: {
    padding: 14,
  },
  assetName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 6,
    lineHeight: 20,
  },
  assetValue: {
    fontSize: 14,
    color: '#FF7A5A',
    fontWeight: '600',
    marginBottom: 10,
  },
  fragmentInfo: {
    marginBottom: 10,
  },
  fragmentPrice: {
    fontSize: 12,
    color: '#6F6F6F',
    fontWeight: '500',
  },
  availabilityBar: {
    height: 4,
    backgroundColor: '#F2F3F5',
    borderRadius: 2,
    marginBottom: 6,
    overflow: 'hidden',
  },
  availabilityFill: {
    height: '100%',
    backgroundColor: '#FF7A5A',
    borderRadius: 2,
  },
  availabilityText: {
    fontSize: 10,
    color: '#6F6F6F',
    fontWeight: '500',
  },
  searchRow: {
    paddingHorizontal: 24,
    marginBottom: 12,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: '#1F1F1F',
    paddingVertical: 0,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    marginBottom: 16,
    gap: 12,
  },
  chipScroll: {
    flex: 1,
    maxHeight: 40,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    marginRight: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  chipActive: {
    backgroundColor: '#FF7A5A',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6F6F6F',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  sortButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1F1F1F',
    maxWidth: 100,
  },
  sortMenu: {
    marginHorizontal: 24,
    marginBottom: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  sortOption: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  sortOptionActive: {
    backgroundColor: 'rgba(255, 122, 90, 0.12)',
  },
  sortOptionText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#1F1F1F',
  },
  sortOptionTextActive: {
    color: '#FF7A5A',
    fontWeight: '600',
  },
});
