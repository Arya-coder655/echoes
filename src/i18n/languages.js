export const STORAGE_KEY_LANGUAGE = 'echoes_language_v1';

export const SUPPORTED_LANGUAGES = [
  {
    code: 'en',
    flag: '🇺🇸',
    nativeName: 'English',
    englishName: 'English',
    dir: 'ltr',
    dateLocale: 'en-US',
    previewPhrase: 'Where Unspoken Words Finally Find Peace.',
    reviewedStatus: 'native_default'
  },
  {
    code: 'zh-CN',
    flag: '🇨🇳',
    nativeName: '简体中文',
    englishName: 'Chinese (Simplified)',
    dir: 'ltr',
    dateLocale: 'zh-CN',
    previewPhrase: '让未说出口的话语，终得宁静安放。',
    reviewedStatus: 'curated_needs_native_review'
  },
  {
    code: 'hi',
    flag: '🇮🇳',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    dir: 'ltr',
    dateLocale: 'hi-IN',
    previewPhrase: 'जहाँ अनकहे अल्फ़ाज़ को आख़िरकार सुकून मिलता है।',
    reviewedStatus: 'curated_needs_native_review'
  },
  {
    code: 'es',
    flag: '🇪🇸',
    nativeName: 'Español',
    englishName: 'Spanish',
    dir: 'ltr',
    dateLocale: 'es-ES',
    previewPhrase: 'Donde las palabras calladas por fin encuentran paz.',
    reviewedStatus: 'curated_needs_native_review'
  },
  {
    code: 'ar',
    flag: '🇸🇦',
    nativeName: 'العربية',
    englishName: 'Arabic',
    dir: 'rtl',
    dateLocale: 'ar-SA',
    previewPhrase: 'حيث تجد الكلمات غير المعلنة سكينتها أخيرًا.',
    reviewedStatus: 'curated_needs_native_review'
  },
  {
    code: 'fr',
    flag: '🇫🇷',
    nativeName: 'Français',
    englishName: 'French',
    dir: 'ltr',
    dateLocale: 'fr-FR',
    previewPhrase: 'Là où les mots tus trouvent enfin la paix.',
    reviewedStatus: 'curated_needs_native_review'
  },
  {
    code: 'bn',
    flag: '🇧🇩',
    nativeName: 'বাংলা',
    englishName: 'Bengali',
    dir: 'ltr',
    dateLocale: 'bn-BD',
    previewPhrase: 'যেখানে না বলা কথাগুলো অবশেষে শান্তি খুঁজে পায়।',
    reviewedStatus: 'curated_needs_native_review'
  },
  {
    code: 'pt-BR',
    flag: '🇧🇷',
    nativeName: 'Português (Brasil)',
    englishName: 'Portuguese',
    dir: 'ltr',
    dateLocale: 'pt-BR',
    previewPhrase: 'Onde palavras não ditas finalmente encontram paz.',
    reviewedStatus: 'curated_needs_native_review'
  },
  {
    code: 'id',
    flag: '🇮🇩',
    nativeName: 'Bahasa Indonesia',
    englishName: 'Indonesian',
    dir: 'ltr',
    dateLocale: 'id-ID',
    previewPhrase: 'Tempat kata-kata yang tak terucap akhirnya menemukan damai.',
    reviewedStatus: 'curated_needs_native_review'
  },
  {
    code: 'ur',
    flag: '🇵🇰',
    nativeName: 'اردو',
    englishName: 'Urdu',
    dir: 'rtl',
    dateLocale: 'ur-PK',
    previewPhrase: 'جہاں ان کہے لفظوں کو بالآخر سکون ملتا ہے۔',
    reviewedStatus: 'curated_needs_native_review'
  },
  {
    code: 'de',
    flag: '🇩🇪',
    nativeName: 'Deutsch',
    englishName: 'German',
    dir: 'ltr',
    dateLocale: 'de-DE',
    previewPhrase: 'Wo unausgesprochene Worte endlich Frieden finden.',
    reviewedStatus: 'curated_needs_native_review'
  },
  {
    code: 'ru',
    flag: '🇷🇺',
    nativeName: 'Русский',
    englishName: 'Russian',
    dir: 'ltr',
    dateLocale: 'ru-RU',
    previewPhrase: 'Где несказанные слова наконец обретают покой.',
    reviewedStatus: 'curated_needs_native_review'
  },
  {
    code: 'ja',
    flag: '🇯🇵',
    nativeName: '日本語',
    englishName: 'Japanese',
    dir: 'ltr',
    dateLocale: 'ja-JP',
    previewPhrase: '言えなかった想いが、ようやく安らぎに辿り着く場所。',
    reviewedStatus: 'curated_needs_native_review'
  },
  {
    code: 'ko',
    flag: '🇰🇷',
    nativeName: '한국어',
    englishName: 'Korean',
    dir: 'ltr',
    dateLocale: 'ko-KR',
    previewPhrase: '전하지 못한 말들이 마침내 평온을 찾는 곳.',
    reviewedStatus: 'curated_needs_native_review'
  },
  {
    code: 'it',
    flag: '🇮🇹',
    nativeName: 'Italiano',
    englishName: 'Italian',
    dir: 'ltr',
    dateLocale: 'it-IT',
    previewPhrase: 'Dove le parole taciute trovano finalmente pace.',
    reviewedStatus: 'curated_needs_native_review'
  }
];

export const SUPPORTED_LANGUAGE_CODES = SUPPORTED_LANGUAGES.map((l) => l.code);

export const LANGUAGE_MAP = Object.fromEntries(
  SUPPORTED_LANGUAGES.map((lang) => [lang.code, lang])
);

export const RTL_LANGUAGES = new Set(
  SUPPORTED_LANGUAGES.filter((l) => l.dir === 'rtl').map((l) => l.code)
);

export function getLanguageMeta(code) {
  return LANGUAGE_MAP[resolveSupportedLanguage(code)] || SUPPORTED_LANGUAGES[0];
}

export function isRtlLanguage(code) {
  return RTL_LANGUAGES.has(resolveSupportedLanguage(code));
}

export function resolveSupportedLanguage(raw) {
  if (!raw || typeof raw !== 'string') return 'en';
  const normalized = raw.trim();
  if (LANGUAGE_MAP[normalized]) return normalized;

  const lower = normalized.toLowerCase();
  if (lower.startsWith('zh')) return 'zh-CN';
  if (lower.startsWith('pt')) return 'pt-BR';

  const exactLower = SUPPORTED_LANGUAGES.find((l) => l.code.toLowerCase() === lower);
  if (exactLower) return exactLower.code;

  const base = lower.split(/[-_]/)[0];
  const byBase = SUPPORTED_LANGUAGES.find((l) => l.code.toLowerCase().split('-')[0] === base);
  return byBase ? byBase.code : 'en';
}
