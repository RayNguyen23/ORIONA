import { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  SafeAreaView,
  Platform,
  Share,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { transactions as transactionsApi } from '@/lib/api';
import { formatCurrency } from '@/lib/format';
import { ArrowLeft, History, DollarSign, ArrowDownToLine, ArrowUpFromLine, Download, SlidersHorizontal } from 'lucide-react-native';

type TxType = 'buy' | 'sell' | 'dividend' | 'deposit' | 'withdraw' | 'reset';

interface TransactionItem {
  id: number | string;
  type: string;
  total_amount: number;
  fee?: number;
  created_at: string;
  asset?: { id: string; name: string; image_url?: string } | null;
}

function getTypeLabel(type: string, t: (key: string) => string): string {
  const lower = (type || '').toLowerCase();
  if (lower === 'buy') return t('tx_buy');
  if (lower === 'sell') return t('tx_sell');
  if (lower === 'dividend') return t('tx_dividend');
  if (lower === 'deposit') return t('tx_deposit');
  if (lower === 'withdraw') return t('tx_withdraw');
  if (lower === 'reset') return t('tx_reset');
  return type || '—';
}

function getTypeColor(type: string): string {
  const t = (type || '').toLowerCase();
  if (t === 'deposit' || t === 'dividend') return '#22c55e';
  if (t === 'withdraw' || t === 'sell') return '#f59e0b';
  if (t === 'buy') return '#6366f1';
  if (t === 'reset') return '#94a3b8';
  return '#71717a';
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    if (isToday) {
      return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
  } catch {
    return iso || '—';
  }
}

const TX_TYPES = ['', 'buy', 'sell', 'dividend', 'deposit', 'withdraw', 'reset'] as const;

export default function TransactionsScreen() {
  const { user, isGuest } = useAuth();
  const { t } = useLanguage();
  const router = useRouter();
  const [list, setList] = useState<TransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterType, setFilterType] = useState<string>('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);

  const fetchList = useCallback(async () => {
    if (isGuest || !user) {
      setList([]);
      setLoading(false);
      return;
    }
    try {
      const params: { limit?: number; type?: string; from_date?: string; to_date?: string } = { limit: 200 };
      if (filterType) params.type = filterType.toUpperCase();
      if (fromDate) params.from_date = fromDate;
      if (toDate) params.to_date = toDate;
      const data = (await transactionsApi.list(params)) as TransactionItem[];
      setList(Array.isArray(data) ? data : []);
    } catch {
      setList([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, isGuest, filterType, fromDate, toDate]);

  useEffect(() => {
    if (isGuest) {
      router.replace('/auth/login');
      return;
    }
    fetchList();
  }, [fetchList, isGuest]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchList();
  };

  const exportCsv = () => {
    if (list.length === 0) return;
    const header = 'Date,Type,Asset,Amount,Fee\n';
    const rows = list.map((tx) => {
      const d = tx.created_at ? new Date(tx.created_at).toISOString() : '';
      const type = (tx.type || '').toLowerCase();
      const asset = (tx.asset?.name ?? '').replace(/"/g, '""');
      const amount = parseFloat(String(tx.total_amount)) ?? 0;
      const fee = parseFloat(String(tx.fee)) ?? 0;
      return `"${d}","${type}","${asset}",${amount},${fee}`;
    });
    const csv = header + rows.join('\n');
    Share.share({
      message: csv,
      title: t('transactions_exportTitle') ?? 'Transactions Export',
    }).catch(() => {});
  };

  const Wrapper = Platform.OS === 'web' ? View : SafeAreaView;

  if (isGuest) {
    return (
      <Wrapper style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <ArrowLeft size={24} color="#1a1a1a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('transactions_title')}</Text>
        </View>
        <View style={styles.centered}>
          <Text style={styles.message}>{t('transactions_pleaseLogin')}</Text>
        </View>
      </Wrapper>
    );
  }

  return (
    <Wrapper style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={24} color="#1a1a1a" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('transactions_title')}</Text>
        {list.length > 0 && (
          <TouchableOpacity style={styles.exportBtn} onPress={exportCsv} activeOpacity={0.8}>
            <Download size={22} color="#FF7A5A" />
            <Text style={styles.exportBtnText}>{t('transactions_export') ?? 'Export'}</Text>
          </TouchableOpacity>
        )}
      </View>

      {!isGuest && list.length > 0 && (
        <View style={styles.filterSection}>
          <TouchableOpacity style={styles.filterToggle} onPress={() => setFilterOpen(!filterOpen)} activeOpacity={0.8}>
            <SlidersHorizontal size={18} color="#FF7A5A" />
            <Text style={styles.filterToggleText}>{t('transactions_filter') ?? 'Filter'}</Text>
          </TouchableOpacity>
          {filterOpen && (
            <View style={styles.filterRow}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.typeChips}>
                {TX_TYPES.map((type) => (
                  <TouchableOpacity
                    key={type || 'all'}
                    style={[styles.typeChip, filterType === type && styles.typeChipActive]}
                    onPress={() => setFilterType(type)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.typeChipText, filterType === type && styles.typeChipTextActive]}>
                      {type ? getTypeLabel(type, t) : (t('transactions_allTypes') ?? 'All')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}
        </View>
      )}

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#FF7A5A" />
        </View>
      ) : list.length === 0 ? (
        <ScrollView
          contentContainerStyle={styles.emptyContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#FF7A5A']} />}
        >
          <History size={48} color="#d4d4d4" />
          <Text style={styles.emptyTitle}>{t('transactions_noTransactions')}</Text>
          <Text style={styles.emptySubtitle}>{t('transactions_emptySubtitle')}</Text>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#FF7A5A']} />}
          showsVerticalScrollIndicator={false}
        >
          {list.map((tx) => {
            const typeLabel = getTypeLabel(tx.type, t);
            const color = getTypeColor(tx.type);
            const isIn = ['deposit', 'dividend'].includes((tx.type || '').toLowerCase());
            const amount = parseFloat(String(tx.total_amount)) || 0;
            const signedAmount = isIn ? Math.abs(amount) : -Math.abs(amount);
            return (
              <View key={String(tx.id)} style={styles.row}>
                <View style={[styles.typeIcon, { backgroundColor: color + '20' }]}>
                  {['deposit', 'dividend'].includes((tx.type || '').toLowerCase()) ? (
                    <ArrowDownToLine size={20} color={color} />
                  ) : ['withdraw', 'sell'].includes((tx.type || '').toLowerCase()) ? (
                    <ArrowUpFromLine size={20} color={color} />
                  ) : (
                    <DollarSign size={20} color={color} />
                  )}
                </View>
                <View style={styles.rowBody}>
                  <Text style={styles.rowType}>{typeLabel}</Text>
                  {tx.asset?.name ? (
                    <Text style={styles.rowAsset} numberOfLines={1}>{tx.asset.name}</Text>
                  ) : null}
                  <Text style={styles.rowDate}>{formatDate(tx.created_at)}</Text>
                </View>
                <Text style={[styles.rowAmount, { color }]}>
                  {formatCurrency(signedAmount, { signed: true })}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      )}
    </Wrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 12 : 52,
    paddingBottom: 16,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.08)',
  },
  backBtn: {
    padding: 8,
    marginRight: 8,
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 122, 90, 0.12)',
  },
  exportBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FF7A5A',
  },
  filterSection: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  filterToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterToggleText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FF7A5A',
  },
  filterRow: {
    marginTop: 12,
  },
  typeChips: {
    maxHeight: 44,
  },
  typeChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#F2F3F5',
    marginRight: 8,
  },
  typeChipActive: {
    backgroundColor: '#FF7A5A',
  },
  typeChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6F6F6F',
  },
  typeChipTextActive: {
    color: '#FFFFFF',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 8,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  typeIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
  },
  rowType: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  rowAsset: {
    fontSize: 13,
    color: '#71717a',
    marginTop: 2,
  },
  rowDate: {
    fontSize: 12,
    color: '#a1a1aa',
    marginTop: 2,
  },
  rowAmount: {
    fontSize: 15,
    fontWeight: '700',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  message: {
    fontSize: 16,
    color: '#71717a',
    textAlign: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#525252',
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#a1a1aa',
    marginTop: 8,
    textAlign: 'center',
  },
});
