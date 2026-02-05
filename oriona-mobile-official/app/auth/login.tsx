import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [show2FA, setShow2FA] = useState(false);
  const [challengeToken, setChallengeToken] = useState('');
  const [twoFACode, setTwoFACode] = useState('');
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [showRecoveryKeySection, setShowRecoveryKeySection] = useState(false);
  const { signIn, signInWithRecoveryKey, complete2FALogin, continueAsGuest } = useAuth();
  const { t } = useLanguage();
  const router = useRouter();

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert(t('alerts_error'), t('alerts_fillAllFields'));
      return;
    }

    setLoading(true);
    try {
      const result = await signIn(email, password);
      if (result?.needs2FA && result.challengeToken) {
        setChallengeToken(result.challengeToken);
        setShow2FA(true);
        setTwoFACode('');
      } else {
        router.replace('/(tabs)');
      }
    } catch (error: any) {
      Alert.alert(t('alerts_error'), error.message);
    } finally {
      setLoading(false);
    }
  };

  const handle2FASubmit = async () => {
    const code = twoFACode.replace(/\s/g, '');
    if (!code || code.length < 6) {
      Alert.alert(t('alerts_error'), t('profile_2fa_invalidCode') ?? 'Enter the 6-digit code from your authenticator app.');
      return;
    }
    setLoading(true);
    try {
      await complete2FALogin(challengeToken, code);
      router.replace('/(tabs)');
    } catch (error: any) {
      Alert.alert(t('alerts_error'), error.message ?? 'Invalid or expired code.');
    } finally {
      setLoading(false);
    }
  };

  const handleGuestContinue = async () => {
    setLoading(true);
    try {
      await continueAsGuest();
      router.replace('/(tabs)');
    } catch (error: any) {
      Alert.alert(t('alerts_error'), t('alerts_continueGuestFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleRecoveryKeyLogin = async () => {
    const key = recoveryKeyInput.trim();
    if (!key || key.length < 16) {
      Alert.alert(t('alerts_error'), t('auth_recoveryKey_invalid') ?? 'Enter your recovery key (saved at signup).');
      return;
    }
    setLoading(true);
    try {
      await signInWithRecoveryKey(key);
      router.replace('/(tabs)');
    } catch (error: any) {
      Alert.alert(t('alerts_error'), error.message ?? 'Invalid recovery key.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.content}
      >
        <View style={styles.header}>
          <Text style={styles.logo}>ORIONA</Text>
          <Text style={styles.slogan}>Own the Infinite</Text>
        </View>

        <View style={styles.form}>
          {show2FA ? (
            <>
              <Text style={styles.twoFATitle}>{t('profile_twoFaTitle') ?? 'Two-Factor Authentication'}</Text>
              <Text style={styles.twoFASubtitle}>
                {t('profile_twoFaSubtitle') ?? 'Enter the 6-digit code from your authenticator app.'}
              </Text>
              <View style={styles.inputContainer}>
                <Text style={styles.label}>{t('profile_2fa_code') ?? 'Code'}</Text>
                <View style={styles.inputWrapper}>
                  <TextInput
                    style={styles.input}
                    value={twoFACode}
                    onChangeText={setTwoFACode}
                    placeholder="000000"
                    placeholderTextColor="#999"
                    keyboardType="number-pad"
                    maxLength={8}
                    autoFocus
                  />
                </View>
              </View>
              <TouchableOpacity
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handle2FASubmit}
                disabled={loading}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={['#FFB199', '#FF7A5A', '#FF5F6D']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.buttonGradient}
                >
                  <Text style={styles.buttonText}>
                    {loading ? (t('common_loading') ?? 'Verifying...') : (t('profile_2fa_verify') ?? 'Verify')}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.linkButton}
                onPress={() => { setShow2FA(false); setChallengeToken(''); }}
                activeOpacity={0.7}
              >
                <Text style={styles.linkText}>← {t('common_back') ?? 'Back'}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <View style={styles.inputContainer}>
                <Text style={styles.label}>Email</Text>
                <View style={styles.inputWrapper}>
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="your@email.com"
                    placeholderTextColor="#999"
                    autoCapitalize="none"
                    keyboardType="email-address"
                  />
                </View>
              </View>

              <View style={styles.inputContainer}>
                <Text style={styles.label}>{t('auth_login_password')}</Text>
                <View style={styles.inputWrapper}>
                  <TextInput
                    style={styles.passwordInput}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="••••••••"
                    placeholderTextColor="#999"
                    secureTextEntry={!showPassword}
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword((p) => !p)}
                    style={styles.eyeButton}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  >
                    {showPassword ? <EyeOff size={20} color="#6F6F6F" /> : <Eye size={20} color="#6F6F6F" />}
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handleLogin}
                disabled={loading}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={['#FFB199', '#FF7A5A', '#FF5F6D']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.buttonGradient}
                >
                  <Text style={styles.buttonText}>
                    {loading ? t('auth_login_signingIn') : t('auth_login_signIn')}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </>
          )}

          {!show2FA && (

            <TouchableOpacity
              style={styles.linkButton}
              onPress={() => router.push('/auth/register')}
              activeOpacity={0.7}
            >
              <Text style={styles.linkText}>
                {t('auth_login_noAccount')} <Text style={styles.linkTextBold}>{t('auth_login_signUp')}</Text>
              </Text>
            </TouchableOpacity>
          )}

          {!show2FA && (
            <>
              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>{t('common_or')}</Text>
                <View style={styles.dividerLine} />
              </View>

              {!showRecoveryKeySection ? (
                <TouchableOpacity
                  style={styles.recoveryKeyLink}
                  onPress={() => setShowRecoveryKeySection(true)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.recoveryKeyLinkText}>{t('auth_recoveryKey_signIn') ?? 'Sign in with recovery key'}</Text>
                </TouchableOpacity>
              ) : (
                <>
                  <View style={styles.inputContainer}>
                    <Text style={styles.label}>{t('auth_recoveryKey_label') ?? 'Recovery key'}</Text>
                    <View style={styles.inputWrapper}>
                      <TextInput
                        style={styles.input}
                        value={recoveryKeyInput}
                        onChangeText={setRecoveryKeyInput}
                        placeholder={t('auth_recoveryKey_placeholder') ?? 'Paste the key you saved at signup'}
                        placeholderTextColor="#999"
                        autoCapitalize="none"
                        autoCorrect={false}
                        secureTextEntry
                      />
                    </View>
                  </View>
                  <TouchableOpacity
                    style={[styles.recoveryKeyButton, loading && styles.buttonDisabled]}
                    onPress={handleRecoveryKeyLogin}
                    disabled={loading}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.recoveryKeyButtonText}>
                      {loading ? (t('common_loading') ?? 'Signing in...') : (t('auth_recoveryKey_signIn') ?? 'Sign in with key')}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.linkButton}
                    onPress={() => { setShowRecoveryKeySection(false); setRecoveryKeyInput(''); }}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.linkText}>← {t('common_back') ?? 'Back'}</Text>
                  </TouchableOpacity>
                </>
              )}

              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>{t('common_or')}</Text>
                <View style={styles.dividerLine} />
              </View>

              <TouchableOpacity
                style={styles.guestButton}
                onPress={handleGuestContinue}
                disabled={loading}
                activeOpacity={0.8}
              >
                <Text style={styles.guestButtonText}>{t('auth_login_continueGuest')}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F3F5',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  header: {
    alignItems: 'center',
    marginBottom: 48,
  },
  logo: {
    fontSize: 42,
    fontWeight: '700',
    color: '#1F1F1F',
    letterSpacing: 2,
  },
  slogan: {
    fontSize: 15,
    color: '#6F6F6F',
    marginTop: 8,
    fontWeight: '500',
    letterSpacing: 0.5,
  },
  form: {
    width: '100%',
  },
  inputContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    color: '#6F6F6F',
    marginBottom: 10,
    fontWeight: '500',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 25,
    elevation: 5,
  },
  input: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    fontSize: 16,
    color: '#1F1F1F',
    fontWeight: '500',
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingRight: 52,
    fontSize: 16,
    color: '#1F1F1F',
    fontWeight: '500',
  },
  eyeButton: {
    position: 'absolute',
    right: 12,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  button: {
    marginTop: 12,
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#FF7A5A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 8,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonGradient: {
    paddingVertical: 18,
    alignItems: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  linkButton: {
    marginTop: 24,
    alignItems: 'center',
  },
  linkText: {
    fontSize: 14,
    color: '#6F6F6F',
  },
  linkTextBold: {
    color: '#FF7A5A',
    fontWeight: '600',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 32,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
  },
  dividerText: {
    marginHorizontal: 16,
    fontSize: 12,
    color: '#6F6F6F',
    fontWeight: '600',
  },
  guestButton: {
    borderRadius: 28,
    paddingVertical: 18,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#E0E0E0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 15,
    elevation: 4,
  },
  guestButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#6F6F6F',
  },
  twoFATitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 8,
    textAlign: 'center',
  },
  twoFASubtitle: {
    fontSize: 14,
    color: '#6F6F6F',
    marginBottom: 24,
    textAlign: 'center',
  },
  recoveryKeyLink: {
    marginBottom: 16,
    alignItems: 'center',
  },
  recoveryKeyLinkText: {
    fontSize: 14,
    color: '#6366f1',
    fontWeight: '600',
  },
  recoveryKeyButton: {
    marginTop: 12,
    borderRadius: 28,
    paddingVertical: 18,
    alignItems: 'center',
    backgroundColor: '#6366f1',
  },
  recoveryKeyButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
