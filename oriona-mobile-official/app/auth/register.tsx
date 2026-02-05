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
  Modal,
} from 'react-native';
import { Eye, EyeOff, Copy } from 'lucide-react-native';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';

export default function Register() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showRecoveryKeyModal, setShowRecoveryKeyModal] = useState(false);
  const [recoveryKeyToShow, setRecoveryKeyToShow] = useState('');
  const { signUp } = useAuth();
  const { t } = useLanguage();
  const router = useRouter();

  const handleRegister = async () => {
    if (!email || !password || !confirmPassword) {
      Alert.alert(t('alerts_error'), t('alerts_fillAllFields'));
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert(t('alerts_error'), t('alerts_passwordsNoMatch'));
      return;
    }

    if (password.length < 6) {
      Alert.alert(t('alerts_error'), t('alerts_passwordMinLength'));
      return;
    }

    setLoading(true);
    try {
      const res = await signUp(email, password);
      if (res?.data?.recoveryKey) {
        setRecoveryKeyToShow(res.data.recoveryKey);
        setShowRecoveryKeyModal(true);
      } else {
        Alert.alert(t('alerts_success'), t('auth_register_successMessage'));
        router.replace('/auth/login');
      }
    } catch (error: any) {
      Alert.alert(t('alerts_error'), error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyRecoveryKey = async () => {
    try {
      const Clipboard = await import('expo-clipboard').then((m) => m.default ?? m);
      await Clipboard.setStringAsync(recoveryKeyToShow);
      Alert.alert(t('alerts_success'), t('auth_recoveryKey_copied') ?? 'Recovery key copied.');
    } catch {
      Alert.alert(t('alerts_success'), t('auth_recoveryKey_selectToCopy') ?? 'Select the key above and copy it.');
    }
  };

  const handleRecoveryKeyContinue = () => {
    setShowRecoveryKeyModal(false);
    setRecoveryKeyToShow('');
    router.replace('/(tabs)');
  };

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.content}
      >
        <View style={styles.header}>
          <Text style={styles.logo}>ORIONA</Text>
          <Text style={styles.slogan}>{t('common_slogan')}</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.inputContainer}>
            <Text style={styles.label}>{t('auth_login_email')}</Text>
            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder={t('auth_login_placeholderEmail')}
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

          <View style={styles.inputContainer}>
            <Text style={styles.label}>{t('auth_register_confirmPassword')}</Text>
            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.passwordInput}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="••••••••"
                placeholderTextColor="#999"
                secureTextEntry={!showConfirmPassword}
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPassword((p) => !p)}
                style={styles.eyeButton}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                {showConfirmPassword ? <EyeOff size={20} color="#6F6F6F" /> : <Eye size={20} color="#6F6F6F" />}
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleRegister}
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
                {loading ? t('auth_register_creating') : t('auth_register_createAccount')}
              </Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.linkButton}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <Text style={styles.linkText}>
              {t('auth_register_haveAccount')} <Text style={styles.linkTextBold}>{t('auth_register_signIn')}</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Recovery key modal (shown once after signup) */}
      <Modal visible={showRecoveryKeyModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('auth_recoveryKey_title') ?? 'Save your recovery key'}</Text>
            <Text style={styles.modalHint}>
              {t('auth_recoveryKey_hint') ?? 'Store this key safely. You can use it to sign in without email/password. We cannot recover it for you.'}
            </Text>
            <TextInput
              style={styles.recoveryKeyInput}
              value={recoveryKeyToShow}
              editable={false}
              multiline
              selectTextOnFocus
            />
            <TouchableOpacity style={styles.copyButton} onPress={handleCopyRecoveryKey} activeOpacity={0.8}>
              <Copy size={18} color="#FFFFFF" />
              <Text style={styles.copyButtonText}>{t('auth_recoveryKey_copy') ?? 'Copy'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.continueButton} onPress={handleRecoveryKeyContinue} activeOpacity={0.8}>
              <Text style={styles.continueButtonText}>{t('auth_recoveryKey_continue') ?? "I've saved it - Continue"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1F1F1F',
    marginBottom: 8,
  },
  modalHint: {
    fontSize: 14,
    color: '#6F6F6F',
    marginBottom: 16,
  },
  recoveryKeyInput: {
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
    borderRadius: 12,
    padding: 12,
    fontSize: 12,
    color: '#1F1F1F',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    maxHeight: 120,
    marginBottom: 16,
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#6366f1',
    paddingVertical: 14,
    borderRadius: 14,
    marginBottom: 12,
  },
  copyButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  continueButton: {
    backgroundColor: '#FF7A5A',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  continueButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
