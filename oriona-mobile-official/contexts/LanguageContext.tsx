import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Locale } from '@/lib/i18n';
import { TRANSLATIONS, interpolate } from '@/lib/translations';

const STORAGE_KEY = '@oriona_locale';

interface LanguageContextType {
  locale: Locale;
  setLocale: (locale: Locale) => Promise<void>;
  /** Translate key; use {0}, {1} in string and pass args: t('key', val1, val2) */
  t: (key: string, ...args: (string | number)[]) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const DEFAULT_LOCALE: Locale = 'en';

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored && (stored === 'en' || stored === 'vi' || stored === 'fr' || stored === 'es' || stored === 'la')) {
          setLocaleState(stored as Locale);
        }
      } catch {
        // keep default
      }
    })();
  }, []);

  const setLocale = useCallback(async (newLocale: Locale) => {
    setLocaleState(newLocale);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, newLocale);
    } catch {
      // ignore
    }
  }, []);

  const t = useMemo(() => {
    return (key: string, ...args: (string | number)[]) => {
      const map = TRANSLATIONS[locale] ?? TRANSLATIONS.en;
      const str = map[key] ?? TRANSLATIONS.en[key] ?? key;
      return args.length > 0 ? interpolate(str, ...args) : str;
    };
  }, [locale]);

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (ctx === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
