/**
 * App locale and translations for the language selector and future i18n.
 * Default: English. Options: Vietnamese, French, Spanish, Latin.
 */
export type Locale = 'en' | 'vi' | 'fr' | 'es' | 'la';

export const LOCALES: Locale[] = ['en', 'vi', 'fr', 'es', 'la'];

/** Language names in each locale (for the profile language section) */
export const LANGUAGE_NAMES: Record<Locale, Record<Locale, string>> = {
  en: {
    en: 'English',
    vi: 'Vietnamese',
    fr: 'French',
    es: 'Spanish',
    la: 'Latin',
  },
  vi: {
    en: 'Tiếng Anh',
    vi: 'Tiếng Việt',
    fr: 'Tiếng Pháp',
    es: 'Tiếng Tây Ban Nha',
    la: 'Latin',
  },
  fr: {
    en: 'Anglais',
    vi: 'Vietnamien',
    fr: 'Français',
    es: 'Espagnol',
    la: 'Latin',
  },
  es: {
    en: 'Inglés',
    vi: 'Vietnamita',
    fr: 'Francés',
    es: 'Español',
    la: 'Latín',
  },
  la: {
    en: 'Anglica',
    vi: 'Vietnamica',
    fr: 'Gallica',
    es: 'Hispanica',
    la: 'Latina',
  },
};

/** Section title "Language" in each locale */
export const LANGUAGE_SECTION_TITLE: Record<Locale, string> = {
  en: 'Language',
  vi: 'Ngôn ngữ',
  fr: 'Langue',
  es: 'Idioma',
  la: 'Lingua',
};
