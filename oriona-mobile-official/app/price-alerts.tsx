import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Platform,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { priceAlerts as priceAlertsApi, assetDisplayImageUrl } from '@/lib/api';
import type { PriceAlert } from '@/lib/api';
import { formatCurrency } from '@/lib/format';
import { ArrowLeft, Bell, Trash2, TrendingUp, TrendingDown } from 'lucide-react-native';

export default function PriceAlertsScreen() {
  const { user, isGuest } = useAuth();
  const { t } = useLanguage();
  const router = useRouter();
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterTriggered, setFilterTriggered] = useState<'all' | 'active' | 'triggered'>('all');

  const fetchAlerts = async () => {
    if (isGuest || !user) {
      setAlerts([]);
      setLoading(false);
      return;
    }
    try {
      const params: { triggered?: 'true' | 'false' } | undefined =
        filterTriggered === 'active' ? { triggered: 'false' } : filterTriggered === 'triggered' ? { triggered: 'true' } : undefined;
      const data = await priceAlertsApi.list(params);
      setAlerts(Array.isArray(data) ? data : []);
    } catch {
      setAlerts([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAlerts();
  }, [user, isGuest, filterTriggered]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchAlerts();
  };

  const deleteAlert = (id: number | string) => {
    Alert.alert(
      t('alerts_deleteAlertTitle') ?? 'Delete Alert',
      t('alerts_deleteAlertMessage') ?? 'Remove this price alert?',
      [
        { text: t('alerts_cancel'), style: 'cancel' },
        {
          text: t('common_delete') ?? 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await priceAlertsApi.delete(id);
              fetchAlerts();
            } catch {
              Alert.alert(t('alerts_error'), t('alerts_deleteFailed') ?? 'Failed to delete');
            }
          },
        },
      ]
    );
  };

  if (isGuest || !user) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <ArrowLeft size={24} color="#1F1F1F" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('priceAlerts_title') ?? 'Price Alerts'}</Text>
        </View>
        <View style={styles.centered}>
          <Bell size={48} color="#d4d4d4" />
          <Text style={styles.message}>{t('priceAlerts_pleaseLogin') ?? 'Please log in to manage price alerts.'}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={24} color="#1F1F1F" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('priceAlerts_title') ?? 'Price Alerts'}</Text>
      </View>

      <View style={styles.filterRow}>
        {(['all', 'active', 'triggered'] as const).map((key) => (
          <TouchableOpacity
            key={key}
            style={[styles.filterChip, filterTriggered === key && styles.filterChipActive]}
            onPress={() => setFilterTriggered(key)}
            activeOpacity={0.8}
          >
            <Text style={[styles.filterChipText, filterTriggered === key && styles.filterChipTextActive]}>
              {key === 'all' ? (t('priceAlerts_all') ?? 'All') : key === 'active' ? (t('priceAlerts_active') ?? 'Active') : (t('priceAlerts_triggered') ?? 'Triggered')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#FF7A5A" />
        </View>
      ) : alerts.length === 0 ? (
        <ScrollView
          contentContainerStyle={styles.emptyContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#FF7A5A']} />}
        >
          <Bell size={48} color="#d4d4d4" />
          <Text style={styles.emptyTitle}>{t('priceAlerts_noAlerts') ?? 'No price alerts'}</Text>
          <Text style={styles.emptySubtitle}>{t('priceAlerts_emptySubtitle') ?? 'Set alerts from an asset detail page.'}</Text>
          <TouchableOpacity style={styles.browseBtn} onPress={() => router.push('/marketplace')} activeOpacity={0.8}>
            <Text style={styles.browseBtnText}>{t('home_browseMarketplace')}</Text>
          </TouchableOpacity>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#FF7A5A']} />}
          showsVerticalScrollIndicator={false}
        >
          {alerts.map((alert) => (
            <View key={alert.id} style={[styles.alertCard, alert.is_triggered && styles.alertCardTriggered]}>
              <View style={styles.alertBody}>
                <Text style={styles.alertAssetName} numberOfLines={1}>{alert.asset_name}</Text>
                <View style={styles.alertRow}>
                  <Text style={styles.alertTarget}>
                    {alert.direction === 'above' ? '≥' : '≤'} {formatCurrency(alert.target_price)}
                  </Text>
                  {alert.is_triggered && (
                    <View style={styles.triggeredBadge}>
                      <Text style={styles.triggeredBadgeText}>{t('priceAlerts_triggered') ?? 'Triggered'}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.alertDate}>
                  {alert.is_triggered && alert.triggered_at
                    ? `${t('priceAlerts_triggeredAt') ?? 'Triggered'}: ${new Date(alert.triggered_at).toLocaleString()}`
                    : `${t('priceAlerts_created') ?? 'Created'}: ${new Date(alert.created_at).toLocaleString()}`}
                </Text>
              </View>
              <TouchableOpacity style={styles.deleteBtn} onPress={() => deleteAlert(alert.id)} activeOpacity={0.7}>
                <Trash2 size={20} color="#FF3B30" />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F2F3F5' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 12 : 52,
    paddingBottom: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.08)',
  },
  backBtn: { padding: 8, marginRight: 8 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#1F1F1F' },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
    backgroundColor: '#FFFFFF',
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F2F3F5',
  },
  filterChipActive: { backgroundColor: '#FF7A5A' },
  filterChipText: { fontSize: 13, fontWeight: '600', color: '#6F6F6F' },
  filterChipTextActive: { color: '#FFFFFF' },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 100 },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  alertCardTriggered: { opacity: 0.85 },
  alertBody: { flex: 1, minWidth: 0 },
  alertAssetName: { fontSize: 16, fontWeight: '700', color: '#1F1F1F', marginBottom: 6 },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  alertTarget: { fontSize: 14, fontWeight: '600', color: '#FF7A5A' },
  triggeredBadge: { backgroundColor: 'rgba(52, 199, 89, 0.15)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  triggeredBadgeText: { fontSize: 11, fontWeight: '600', color: '#34C759' },
  alertDate: { fontSize: 12, color: '#6F6F6F' },
  deleteBtn: { padding: 8 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  message: { fontSize: 16, color: '#6F6F6F', textAlign: 'center', marginTop: 16 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: '#525252', marginTop: 16 },
  emptySubtitle: { fontSize: 14, color: '#6F6F6F', marginTop: 8, textAlign: 'center' },
  browseBtn: { marginTop: 24, paddingVertical: 14, paddingHorizontal: 24, backgroundColor: '#FF7A5A', borderRadius: 14 },
  browseBtnText: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
});
