import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  TextInput,
  Switch,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '@/contexts/AuthContext';
import { useBiometric } from '@/contexts/BiometricContext';
import { transactions, portfolio, auth, profile as apiProfile } from '@/lib/api';
import { env } from '@/lib/env';
import { formatCurrency, formatPercent } from '@/lib/format';
import { useRouter } from 'expo-router';
import {
  User,
  Mail,
  Calendar,
  DollarSign,
  TrendingUp,
  LogOut,
  Award,
  Target,
  Sparkles,
  Users,
  Shield,
  Phone,
  Lock,
  Wallet,
  Trash2,
  Share2,
  Trophy,
  Flame,
  ArrowDownToLine,
  ArrowUpFromLine,
  History,
  Globe,
  Check,
} from 'lucide-react-native';
import { UserFragment, Asset } from '@/types/database';
import { useLanguage } from '@/contexts/LanguageContext';
import { LOCALES, LANGUAGE_NAMES, type Locale } from '@/lib/i18n';

export default function Profile() {
  const { user, profile, signOut, isGuest, refreshProfile } = useAuth();
  const { biometricEnabled, setBiometricEnabled, biometricAvailable } = useBiometric();
  const { locale, setLocale, t } = useLanguage();
  const router = useRouter();
  const [stats, setStats] = useState({
    totalTransactions: 0,
    totalFragments: 0,
    assetsOwned: 0,
    daysActive: 0,
    loginStreak: 5,
    totalInvested: 0,
    portfolioValue: 0,
    totalProfit: 0,
    totalFeesPaid: 0,
    totalDividends: 0,
    bestAsset: '',
    worstAsset: '',
    joinedDate: '',
  });
  const [loading, setLoading] = useState(true);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [show2FAModal, setShow2FAModal] = useState(false);
  const [twoFASetupSecret, setTwoFASetupSecret] = useState('');
  const [twoFACode, setTwoFACode] = useState('');
  const [twoFAPassword, setTwoFAPassword] = useState('');
  const [twoFADisableCode, setTwoFADisableCode] = useState('');
  const [twoFALoading, setTwoFALoading] = useState(false);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [walletAddressInput, setWalletAddressInput] = useState('');
  const [walletSaving, setWalletSaving] = useState(false);

  useEffect(() => {
    if (isGuest) {
      router.replace('/auth/login');
      return;
    }
    if (user) {
      fetchUserStats();
      auth.get2FAStatus().then((r) => setTwoFactorEnabled(r.two_factor_enabled ?? false)).catch(() => setTwoFactorEnabled(false));
    }
  }, [user, isGuest]);

  const fetchUserStats = async () => {
    if (!user || isGuest) return;

    setLoading(true);

    try {
      const [txList, fragments] = await Promise.all([
        transactions.list({ limit: 500 }),
        portfolio.fragments(),
      ]);

      const txs = (txList || []) as { fee?: number; type?: string; total_amount?: number }[];
      const frags = (fragments || []) as (UserFragment & { asset?: Asset })[];

      const totalDividendsFromTxs = txs
        .filter((t) => String(t.type || '').toLowerCase() === 'dividend')
        .reduce((s, t) => s + (parseFloat(String(t.total_amount || 0)) || 0), 0);

      let totalInvested = 0;
      let portfolioValue = 0;
      let bestAssetName = '';
      let worstAssetName = '';
      let bestROI = -Infinity;
      let worstROI = Infinity;

      frags.forEach((frag: UserFragment & { asset?: Asset }) => {
        const invested = (frag.fragments_owned ?? 0) * (frag.purchase_price_avg ?? 0);
        const current = (frag.fragments_owned ?? 0) * (frag.asset?.fragment_price || 0);
        const roi = invested ? ((current - invested) / invested) * 100 : 0;

        totalInvested += invested;
        portfolioValue += current;

        if (roi > bestROI) {
          bestROI = roi;
          bestAssetName = frag.asset?.name || '';
        }
        if (roi < worstROI) {
          worstROI = roi;
          worstAssetName = frag.asset?.name || '';
        }
      });

      const totalProfit = portfolioValue - totalInvested;
      const totalFees = txs.reduce((sum, t) => sum + (t.fee || 0), 0);

      const joinDate = new Date(user.created_at);
      const daysSinceJoin = Math.floor((Date.now() - joinDate.getTime()) / (1000 * 60 * 60 * 24));

      setStats({
        totalTransactions: txs.length,
        totalFragments: frags.reduce((sum, f) => sum + (f.fragments_owned ?? 0), 0),
        assetsOwned: frags.length,
        daysActive: daysSinceJoin,
        loginStreak: 5,
        totalInvested,
        portfolioValue,
        totalProfit,
        totalFeesPaid: totalFees,
        totalDividends: totalDividendsFromTxs > 0 ? totalDividendsFromTxs : (profile?.todays_earnings ?? 0),
        bestAsset: bestAssetName,
        worstAsset: worstAssetName,
        joinedDate: joinDate.toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        }),
      });
    } catch {
      setStats((prev) => ({ ...prev }));
    }
    setLoading(false);
  };

  const handleSignOut = async () => {
    Alert.alert(
      t('alerts_signOutTitle'),
      t('alerts_signOutMessage'),
      [
        { text: t('alerts_cancel'), style: 'cancel' },
        {
          text: t('profile_signOut'),
          style: 'destructive',
          onPress: async () => {
            await signOut();
            router.replace('/auth/login');
          },
        },
      ]
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      t('alerts_deleteAccountTitle'),
      t('alerts_deleteAccountMessage'),
      [
        { text: t('alerts_cancel'), style: 'cancel' },
        {
          text: t('profile_deleteAccount'),
          style: 'destructive',
          onPress: () => {
            Alert.alert(t('alerts_deleteAccountTitle'), t('alerts_comingSoon'));
          },
        },
      ]
    );
  };

  const getLevelName = (level: number) => {
    const keys = ['level_novice', 'level_trader', 'level_investor', 'level_strategist', 'level_baron', 'level_tycoon', 'level_magnate', 'level_titan'] as const;
    const idx = Math.min(level - 1, keys.length - 1);
    return idx >= 0 ? t(keys[idx]) : t('level_legend');
  };

  const getAccountTier = () => {
    if (!profile) return 'Free';
    if (profile.wallet_balance > 10000) return 'Whale';
    if (profile.wallet_balance > 1000) return 'Premium';
    return 'Free';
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

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#FF7A5A" />
        </View>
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
        <View style={styles.header}>
          <Text style={styles.pageTitle}>{t('tabs_profile')}</Text>
        </View>

        {/* User Identity Section */}
        <View style={styles.identityCard}>
          <LinearGradient
            colors={['#FFB199', '#FF7A5A', '#FF5F6D']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.identityGradient}
          >
            <View style={styles.avatarCircle}>
              <User size={36} color="#FFFFFF" />
            </View>
            <Text style={styles.userName}>{user?.email?.split('@')[0]}</Text>
            <Text style={styles.userEmail}>{user?.email}</Text>
            <View style={styles.tierBadge}>
              <Trophy size={12} color="#FFFFFF" />
              <Text style={styles.tierText}>{getAccountTier()}</Text>
            </View>
            <Text style={styles.memberSince}>{t('profile_memberSince', stats.joinedDate)}</Text>
          </LinearGradient>
        </View>

        {/* Financial Overview Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <DollarSign size={20} color="#FF7A5A" />
            <Text style={styles.sectionTitle}>Financial Overview</Text>
          </View>
          <View style={styles.financeGrid}>
            <View style={styles.financeCard}>
              <Text style={styles.financeLabel}>Total Invested</Text>
              <Text style={styles.financeValue}>{formatCurrency(stats.totalInvested)}</Text>
            </View>
            <View style={styles.financeCard}>
              <Text style={styles.financeLabel}>Portfolio Value</Text>
              <Text style={styles.financeValue}>{formatCurrency(stats.portfolioValue)}</Text>
            </View>
            <View style={styles.financeCard}>
              <Text style={styles.financeLabel}>Total Profit</Text>
              <Text style={[styles.financeValue, stats.totalProfit >= 0 ? styles.profit : styles.loss]}>
                {formatCurrency(stats.totalProfit, { signed: true })}
              </Text>
            </View>
            <View style={styles.financeCard}>
              <Text style={styles.financeLabel}>Total Fees</Text>
              <Text style={styles.financeValue}>{formatCurrency(stats.totalFeesPaid)}</Text>
            </View>
            <View style={styles.financeCard}>
              <Text style={styles.financeLabel}>Dividends Earned</Text>
              <Text style={styles.financeValue}>{formatCurrency(stats.totalDividends)}</Text>
            </View>
            <View style={styles.financeCard}>
              <Text style={styles.financeLabel}>Best Asset</Text>
              <Text style={styles.financeAsset} numberOfLines={1}>{stats.bestAsset || 'N/A'}</Text>
            </View>
          </View>
        </View>

        {/* Wallet Actions */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Wallet size={20} color="#FF7A5A" />
            <Text style={styles.sectionTitle}>{t('profile_walletActions')}</Text>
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

        {/* Progression & Rank Section */}
        {profile && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Award size={20} color="#FF7A5A" />
              <Text style={styles.sectionTitle}>Progression</Text>
            </View>
            <View style={styles.progressCard}>
              <View style={styles.progressHeader}>
                <View>
                  <Text style={styles.levelNumber}>Level {profile.level}</Text>
                  <Text style={styles.levelName}>{getLevelName(profile.level)}</Text>
                </View>
                <Text style={styles.xpCount}>{profile.xp} XP</Text>
              </View>
              <View style={styles.xpBar}>
                <View style={[styles.xpFill, { width: `${(profile.xp % 1000) / 10}%` }]} />
              </View>
              <Text style={styles.rankText}>Top {Math.round(profile.rank_percentile)}% of all users</Text>

              <View style={styles.badgesContainer}>
                <View style={styles.badge}>
                  <Text style={styles.badgeEmoji}>🌟</Text>
                  <Text style={styles.badgeText}>Early Adopter</Text>
                </View>
                <View style={styles.badge}>
                  <Text style={styles.badgeEmoji}>🐳</Text>
                  <Text style={styles.badgeText}>Whale Tracker</Text>
                </View>
                <View style={styles.badge}>
                  <Text style={styles.badgeEmoji}>💰</Text>
                  <Text style={styles.badgeText}>Dividend Farmer</Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* Activity Summary Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Target size={20} color="#FF7A5A" />
            <Text style={styles.sectionTitle}>{t('profile_activitySummary')}</Text>
          </View>
          <View style={styles.activityGrid}>
            <View style={styles.activityCard}>
              <TrendingUp size={18} color="#FF7A5A" />
              <Text style={styles.activityValue}>{stats.totalTransactions}</Text>
              <Text style={styles.activityLabel}>{t('profile_totalTrades')}</Text>
            </View>
            <View style={styles.activityCard}>
              <Sparkles size={18} color="#FF7A5A" />
              <Text style={styles.activityValue}>{stats.totalFragments}</Text>
              <Text style={styles.activityLabel}>{t('common_fragments')}</Text>
            </View>
            <View style={styles.activityCard}>
              <Wallet size={18} color="#FF7A5A" />
              <Text style={styles.activityValue}>{stats.assetsOwned}</Text>
              <Text style={styles.activityLabel}>{t('profile_assetsOwned')}</Text>
            </View>
            <View style={styles.activityCard}>
              <Calendar size={18} color="#FF7A5A" />
              <Text style={styles.activityValue}>{stats.daysActive}</Text>
              <Text style={styles.activityLabel}>{t('profile_daysActive')}</Text>
            </View>
            <View style={styles.activityCard}>
              <Flame size={18} color="#FF7A5A" />
              <Text style={styles.activityValue}>{stats.loginStreak}</Text>
              <Text style={styles.activityLabel}>{t('profile_loginStreak')}</Text>
            </View>
          </View>
        </View>

        {/* Referral & Social Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Share2 size={20} color="#FF7A5A" />
            <Text style={styles.sectionTitle}>{t('profile_referralProgram')}</Text>
          </View>
          <View style={styles.referralCard}>
            <Text style={styles.referralLabel}>{t('profile_yourReferralCode')}</Text>
            <View style={styles.referralCodeBox}>
              <Text style={styles.referralCode}>ORIONA{profile?.id.slice(0, 6).toUpperCase()}</Text>
            </View>
            <View style={styles.referralStats}>
              <View style={styles.referralStat}>
                <Text style={styles.referralStatValue}>0</Text>
                <Text style={styles.referralStatLabel}>{t('profile_totalInvites')}</Text>
              </View>
              <View style={styles.referralStat}>
                <Text style={styles.referralStatValue}>{formatCurrency(0)}</Text>
                <Text style={styles.referralStatLabel}>{t('profile_rewardsEarned')}</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.inviteButton}
              activeOpacity={0.8}
              onPress={() => Alert.alert(t('alerts_comingSoon'), t('alerts_comingSoon'))}
            >
              <Users size={16} color="#FFFFFF" />
              <Text style={styles.inviteButtonText}>{t('profile_inviteFriends')}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Language Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Globe size={20} color="#FF7A5A" />
            <Text style={styles.sectionTitle}>{t('profile_language')}</Text>
          </View>
          <View style={styles.languageList}>
            {LOCALES.map((loc) => (
              <TouchableOpacity
                key={loc}
                style={[styles.languageItem, locale === loc && styles.languageItemActive]}
                onPress={() => setLocale(loc as Locale)}
                activeOpacity={0.8}
              >
                <Text style={[styles.languageLabel, locale === loc && styles.languageLabelActive]}>
                  {LANGUAGE_NAMES[locale][loc]}
                </Text>
                {locale === loc && (
                  <Check size={20} color="#FF7A5A" strokeWidth={2.5} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Account & Security Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Shield size={20} color="#FF7A5A" />
            <Text style={styles.sectionTitle}>{t('profile_accountSecurity')}</Text>
          </View>
          <View style={styles.securityList}>
            <View style={styles.securityItem}>
              <Mail size={18} color="#6F6F6F" />
              <View style={styles.securityInfo}>
                <Text style={styles.securityLabel}>{t('profile_email')}</Text>
                <Text style={styles.securityValue}>{user?.email}</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.securityItem}
              onPress={() => {
                setWalletAddressInput(profile?.wallet_address ?? '');
                setShowWalletModal(true);
              }}
              activeOpacity={0.8}
            >
              <Wallet size={18} color="#6F6F6F" />
              <View style={styles.securityInfo}>
                <Text style={styles.securityLabel}>{t('profile_linkedWallet') ?? 'Linked wallet'}</Text>
                <Text style={styles.securityValue}>
                  {profile?.wallet_address
                    ? `${profile.wallet_address.slice(0, 6)}...${profile.wallet_address.slice(-4)}`
                    : (t('profile_notConnected') ?? 'Not connected')}
                </Text>
              </View>
            </TouchableOpacity>
            <View style={styles.securityItem}>
              <Phone size={18} color="#6F6F6F" />
              <View style={styles.securityInfo}>
                <Text style={styles.securityLabel}>{t('profile_phone')}</Text>
                <Text style={styles.securityValue}>{t('profile_notConnected')}</Text>
              </View>
            </View>
            <View style={styles.securityItem}>
              <Lock size={18} color="#6F6F6F" />
              <View style={styles.securityInfo}>
                <Text style={styles.securityLabel}>{t('profile_password')}</Text>
                <Text style={styles.securityValue}>••••••••</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.securityItem}
              onPress={() => setShow2FAModal(true)}
              activeOpacity={0.8}
            >
              <Shield size={18} color="#6F6F6F" />
              <View style={styles.securityInfo}>
                <Text style={styles.securityLabel}>{t('profile_twoFaStatus')}</Text>
                <Text style={styles.securityValue}>
                  {twoFactorEnabled ? (t('profile_enabled') ?? 'Enabled') : (t('profile_notEnabled') ?? 'Not enabled')}
                </Text>
              </View>
            </TouchableOpacity>
            {biometricAvailable && (
              <View style={styles.securityItem}>
                <Lock size={18} color="#6F6F6F" />
                <View style={styles.securityInfo}>
                  <Text style={styles.securityLabel}>Biometric unlock</Text>
                  <Text style={styles.securityValue}>
                    {biometricEnabled ? (t('profile_enabled') ?? 'Enabled') : (t('profile_notEnabled') ?? 'Not enabled')}
                  </Text>
                </View>
                <Switch
                  value={biometricEnabled}
                  onValueChange={(v) => setBiometricEnabled(v)}
                  trackColor={{ false: '#E5E5E5', true: '#FF7A5A' }}
                  thumbColor="#FFFFFF"
                />
              </View>
            )}
          </View>
        </View>

        {/* 2FA Modal */}
        <Modal visible={show2FAModal} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>
                {twoFactorEnabled ? (t('profile_disable2FA') ?? 'Disable 2FA') : (t('profile_enable2FA') ?? 'Enable 2FA')}
              </Text>
              {!twoFactorEnabled && !twoFASetupSecret && (
                <TouchableOpacity
                  style={[styles.modalButton, twoFALoading && styles.modalButtonDisabled]}
                  onPress={async () => {
                    setTwoFALoading(true);
                    try {
                      const r = await auth.setup2FA();
                      setTwoFASetupSecret(r.secret);
                      setTwoFACode('');
                    } catch (e: any) {
                      Alert.alert(t('alerts_error'), e.message ?? 'Setup failed');
                    } finally {
                      setTwoFALoading(false);
                    }
                  }}
                  disabled={twoFALoading}
                >
                  <Text style={styles.modalButtonText}>{t('profile_2fa_setup') ?? 'Generate code & continue'}</Text>
                </TouchableOpacity>
              )}
              {!twoFactorEnabled && twoFASetupSecret && (
                <>
                  <Text style={styles.modalHint}>{t('profile_2fa_enterCode') ?? 'Enter the 6-digit code from your authenticator app to enable 2FA.'}</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={twoFACode}
                    onChangeText={setTwoFACode}
                    placeholder="000000"
                    placeholderTextColor="#999"
                    keyboardType="number-pad"
                    maxLength={8}
                  />
                  <TouchableOpacity
                    style={[styles.modalButton, (twoFALoading || twoFACode.length < 6) && styles.modalButtonDisabled]}
                    onPress={async () => {
                      setTwoFALoading(true);
                      try {
                        await auth.verify2FA(twoFACode);
                        setTwoFactorEnabled(true);
                        setShow2FAModal(false);
                        setTwoFASetupSecret('');
                        setTwoFACode('');
                      } catch (e: any) {
                        Alert.alert(t('alerts_error'), e.message ?? 'Invalid code');
                      } finally {
                        setTwoFALoading(false);
                      }
                    }}
                    disabled={twoFALoading || twoFACode.length < 6}
                  >
                    <Text style={styles.modalButtonText}>{t('profile_2fa_verify') ?? 'Verify & enable'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.modalCancel} onPress={() => { setTwoFASetupSecret(''); setTwoFACode(''); }}>
                    <Text style={styles.modalCancelText}>{t('common_cancel') ?? 'Cancel'}</Text>
                  </TouchableOpacity>
                </>
              )}
              {twoFactorEnabled && (
                <>
                  <Text style={styles.modalHint}>{t('profile_2fa_disableHint') ?? 'Enter your password and current 6-digit code to disable 2FA.'}</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={twoFAPassword}
                    onChangeText={setTwoFAPassword}
                    placeholder={t('profile_password') ?? 'Password'}
                    placeholderTextColor="#999"
                    secureTextEntry
                  />
                  <TextInput
                    style={styles.modalInput}
                    value={twoFADisableCode}
                    onChangeText={setTwoFADisableCode}
                    placeholder="000000"
                    placeholderTextColor="#999"
                    keyboardType="number-pad"
                    maxLength={8}
                  />
                  <TouchableOpacity
                    style={[styles.modalButton, (twoFALoading || !twoFAPassword || twoFADisableCode.length < 6) && styles.modalButtonDisabled]}
                    onPress={async () => {
                      setTwoFALoading(true);
                      try {
                        await auth.disable2FA(twoFAPassword, twoFADisableCode);
                        setTwoFactorEnabled(false);
                        setShow2FAModal(false);
                        setTwoFAPassword('');
                        setTwoFADisableCode('');
                      } catch (e: any) {
                        Alert.alert(t('alerts_error'), e.message ?? 'Failed to disable');
                      } finally {
                        setTwoFALoading(false);
                      }
                    }}
                    disabled={twoFALoading || !twoFAPassword || twoFADisableCode.length < 6}
                  >
                    <Text style={styles.modalButtonText}>{t('profile_disable2FA') ?? 'Disable 2FA'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.modalCancel} onPress={() => setShow2FAModal(false)}>
                    <Text style={styles.modalCancelText}>{t('common_cancel') ?? 'Cancel'}</Text>
                  </TouchableOpacity>
                </>
              )}
              {!twoFactorEnabled && !twoFASetupSecret && (
                <TouchableOpacity style={styles.modalCancel} onPress={() => setShow2FAModal(false)}>
                  <Text style={styles.modalCancelText}>{t('common_cancel') ?? 'Cancel'}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </Modal>

        {/* Link wallet (blockchain) modal */}
        <Modal visible={showWalletModal} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>{t('profile_linkedWallet') ?? 'Linked wallet'}</Text>
              <Text style={styles.modalHint}>
                {t('profile_walletHint') ?? 'Ethereum address (0x + 40 hex). Used to sync fragment ownership on-chain.'}
              </Text>
              <TextInput
                style={styles.modalInput}
                value={walletAddressInput}
                onChangeText={setWalletAddressInput}
                placeholder="0x..."
                placeholderTextColor="#999"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                style={[styles.modalButton, walletSaving && styles.modalButtonDisabled]}
                onPress={async () => {
                  const addr = walletAddressInput.trim();
                  if (!addr) {
                    Alert.alert(t('alerts_error'), t('profile_walletInvalid') ?? 'Enter a valid 0x address.');
                    return;
                  }
                  if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
                    Alert.alert(t('alerts_error'), t('profile_walletInvalid') ?? 'Address must be 0x followed by 40 hex characters.');
                    return;
                  }
                  setWalletSaving(true);
                  try {
                    await apiProfile.update({ wallet_address: addr });
                    await refreshProfile();
                    setShowWalletModal(false);
                    Alert.alert(t('alerts_success') ?? 'Success', t('profile_walletUpdated') ?? 'Wallet linked.');
                  } catch (e: any) {
                    Alert.alert(t('alerts_error'), e.message ?? 'Failed to update wallet');
                  } finally {
                    setWalletSaving(false);
                  }
                }}
                disabled={walletSaving}
              >
                <Text style={styles.modalButtonText}>{walletSaving ? (t('common_loading') ?? 'Saving...') : (t('common_save') ?? 'Save')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setShowWalletModal(false)}>
                <Text style={styles.modalCancelText}>{t('common_cancel') ?? 'Cancel'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Sign Out Button */}
        <View style={styles.section}>
          <TouchableOpacity
            style={styles.signOutButton}
            onPress={handleSignOut}
            activeOpacity={0.8}
          >
            <LogOut size={20} color="#FFFFFF" />
            <Text style={styles.signOutButtonText}>{t('profile_signOut')}</Text>
          </TouchableOpacity>
        </View>

        {/* Danger Zone Section */}
        <View style={styles.section}>
          <View style={styles.dangerHeader}>
            <Text style={styles.dangerTitle}>{t('profile_dangerZone')}</Text>
          </View>
          <TouchableOpacity
            style={styles.deleteButton}
            onPress={handleDeleteAccount}
            activeOpacity={0.8}
          >
            <Trash2 size={18} color="#FF3B30" />
            <Text style={styles.deleteButtonText}>{t('profile_deleteAccount')}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.brandSection}>
          <Text style={styles.brandLogo}>ORIONA</Text>
          <Text style={styles.brandSlogan}>{t('common_slogan')}</Text>
          <Text style={styles.version}>{t('profile_version')} 1.0.0</Text>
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
  pageTitle: {
    fontSize: 32,
    fontWeight: '700',
    color: '#1F1F1F',
  },
  identityCard: {
    marginHorizontal: 24,
    marginBottom: 24,
    borderRadius: 32,
    overflow: 'hidden',
    shadowColor: '#FF7A5A',
    shadowOffset: { width: 0, height: 15 },
    shadowOpacity: 0.35,
    shadowRadius: 30,
    elevation: 12,
  },
  identityGradient: {
    padding: 28,
    alignItems: 'center',
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  userName: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  userEmail: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.85)',
    marginBottom: 14,
    fontWeight: '500',
  },
  tierBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    marginBottom: 12,
  },
  tierText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  memberSince: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.7)',
    fontWeight: '500',
  },
  section: {
    marginHorizontal: 24,
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F1F1F',
  },
  financeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  financeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    width: '48%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  financeLabel: {
    fontSize: 11,
    color: '#6F6F6F',
    marginBottom: 8,
    fontWeight: '500',
  },
  financeValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F1F1F',
  },
  financeAsset: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FF7A5A',
  },
  profit: {
    color: '#34C759',
  },
  loss: {
    color: '#FF3B30',
  },
  progressCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 25,
    elevation: 5,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  levelNumber: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 4,
  },
  levelName: {
    fontSize: 14,
    color: '#FF7A5A',
    fontWeight: '600',
  },
  xpCount: {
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
  rankText: {
    fontSize: 13,
    color: '#6F6F6F',
    fontWeight: '500',
    marginBottom: 20,
  },
  badgesContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  badge: {
    flex: 1,
    backgroundColor: '#F2F3F5',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  badgeEmoji: {
    fontSize: 20,
    marginBottom: 6,
  },
  badgeText: {
    fontSize: 9,
    color: '#6F6F6F',
    fontWeight: '600',
    textAlign: 'center',
  },
  activityGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  activityCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    width: '31%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  activityValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1F1F1F',
    marginVertical: 8,
  },
  activityLabel: {
    fontSize: 10,
    color: '#6F6F6F',
    textAlign: 'center',
    fontWeight: '500',
  },
  referralCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 25,
    elevation: 5,
  },
  referralLabel: {
    fontSize: 13,
    color: '#6F6F6F',
    marginBottom: 10,
    fontWeight: '500',
    textAlign: 'center',
  },
  referralCodeBox: {
    backgroundColor: '#F2F3F5',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  referralCode: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FF7A5A',
    textAlign: 'center',
    letterSpacing: 2,
  },
  referralStats: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  referralStat: {
    flex: 1,
    alignItems: 'center',
  },
  referralStatValue: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 4,
  },
  referralStatLabel: {
    fontSize: 11,
    color: '#6F6F6F',
    fontWeight: '500',
    textAlign: 'center',
  },
  inviteButton: {
    backgroundColor: '#FF7A5A',
    borderRadius: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  inviteButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  languageList: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 15,
    elevation: 4,
  },
  languageItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0, 0, 0, 0.06)',
  },
  languageItemActive: {
    backgroundColor: 'rgba(255, 122, 90, 0.08)',
  },
  languageLabel: {
    fontSize: 16,
    color: '#1F1F1F',
    fontWeight: '500',
  },
  languageLabelActive: {
    fontWeight: '600',
    color: '#FF7A5A',
  },
  securityList: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 15,
    elevation: 4,
  },
  securityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  securityInfo: {
    flex: 1,
  },
  securityLabel: {
    fontSize: 12,
    color: '#6F6F6F',
    marginBottom: 4,
    fontWeight: '500',
  },
  securityValue: {
    fontSize: 14,
    color: '#1F1F1F',
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 16,
    textAlign: 'center',
  },
  modalHint: {
    fontSize: 14,
    color: '#6F6F6F',
    marginBottom: 12,
    textAlign: 'center',
  },
  modalInput: {
    backgroundColor: '#F2F3F5',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#1F1F1F',
    marginBottom: 12,
  },
  modalButton: {
    backgroundColor: '#FF7A5A',
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  modalButtonDisabled: { opacity: 0.6 },
  modalButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  modalCancel: {
    alignItems: 'center',
    marginTop: 16,
  },
  modalCancelText: {
    fontSize: 14,
    color: '#6F6F6F',
    fontWeight: '500',
  },
  signOutButton: {
    backgroundColor: '#FF7A5A',
    borderRadius: 24,
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#FF7A5A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 8,
  },
  signOutButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  dangerHeader: {
    borderTopWidth: 2,
    borderTopColor: '#FF3B30',
    paddingTop: 16,
    marginBottom: 12,
  },
  dangerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FF3B30',
  },
  deleteButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#FF3B30',
    borderRadius: 20,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  deleteButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FF3B30',
  },
  brandSection: {
    paddingHorizontal: 24,
    paddingBottom: 32,
    alignItems: 'center',
  },
  brandLogo: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1F1F1F',
    letterSpacing: 2,
    marginBottom: 4,
  },
  brandSlogan: {
    fontSize: 12,
    color: '#6F6F6F',
    letterSpacing: 1,
    marginBottom: 16,
    fontWeight: '500',
  },
  version: {
    fontSize: 10,
    color: '#9F9F9F',
    fontWeight: '500',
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
