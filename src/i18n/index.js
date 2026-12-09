import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import {
  STORAGE_KEY_LANGUAGE,
  SUPPORTED_LANGUAGE_CODES,
  isRtlLanguage,
  resolveSupportedLanguage
} from './languages';

const LOCALE_LOADERS = {
  'zh-CN': () => import('./locales/zh-CN.json'),
  hi: () => import('./locales/hi.json'),
  es: () => import('./locales/es.json'),
  ar: () => import('./locales/ar.json'),
  fr: () => import('./locales/fr.json'),
  bn: () => import('./locales/bn.json'),
  'pt-BR': () => import('./locales/pt-BR.json'),
  id: () => import('./locales/id.json'),
  ur: () => import('./locales/ur.json'),
  de: () => import('./locales/de.json'),
  ru: () => import('./locales/ru.json'),
  ja: () => import('./locales/ja.json'),
  ko: () => import('./locales/ko.json'),
  it: () => import('./locales/it.json')
};

export function applyDocumentLocale(code) {
  if (typeof document === 'undefined') return;
  const resolved = resolveSupportedLanguage(code);
  const dir = isRtlLanguage(resolved) ? 'rtl' : 'ltr';
  document.documentElement.lang = resolved;
  document.documentElement.dir = dir;
  document.documentElement.dataset.locale = resolved;
  if (document.body) {
    document.body.dir = dir;
  }
}

export async function loadLocaleBundle(code) {
  const resolved = resolveSupportedLanguage(code);
  if (resolved === 'en' || i18n.hasResourceBundle(resolved, 'translation')) {
    return resolved;
  }
  const loader = LOCALE_LOADERS[resolved];
  if (!loader) return 'en';
  const mod = await loader();
  const data = mod?.default || mod;
  if (data) {
    i18n.addResourceBundle(resolved, 'translation', data, true, true);
  }
  return resolved;
}

export function detectInitialLanguage() {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = localStorage.getItem(STORAGE_KEY_LANGUAGE);
    if (saved && SUPPORTED_LANGUAGE_CODES.includes(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage failures
  }

  const browserCandidates = [];
  if (Array.isArray(navigator?.languages)) {
    browserCandidates.push(...navigator.languages);
  }
  if (navigator?.language) {
    browserCandidates.push(navigator.language);
  }

  for (const candidate of browserCandidates) {
    if (!candidate) continue;
    const resolved = resolveSupportedLanguage(candidate);
    if (resolved !== 'en' || String(candidate).toLowerCase().startsWith('en')) {
      return resolved;
    }
  }
  return 'en';
}

export async function setAppLanguage(code, { syncToServer = true } = {}) {
  const resolved = resolveSupportedLanguage(code);
  await loadLocaleBundle(resolved);
  try {
    localStorage.setItem(STORAGE_KEY_LANGUAGE, resolved);
  } catch {
    // Ignore storage quota errors
  }
  await i18n.changeLanguage(resolved);
  applyDocumentLocale(resolved);

  if (syncToServer && typeof window !== 'undefined') {
    import('../utils/api')
      .then(({ updateMyEchoProfileInDb }) => updateMyEchoProfileInDb({ preferredLanguage: resolved }))
      .catch(() => {});
  }
  return resolved;
}

let initPromise = null;

export function initI18n() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const initialLang = detectInitialLanguage();

    await i18n.use(initReactI18next).init({
      resources: {
        en: { translation: en }
      },
      lng: 'en',
      fallbackLng: 'en',
      supportedLngs: SUPPORTED_LANGUAGE_CODES,
      interpolation: {
        escapeValue: false
      },
      returnNull: false,
      returnEmptyString: false
    });

    if (initialLang !== 'en') {
      await loadLocaleBundle(initialLang);
      await i18n.changeLanguage(initialLang);
    }
    applyDocumentLocale(initialLang);

    i18n.on('languageChanged', (lng) => {
      applyDocumentLocale(lng);
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('echoes:restore-language', (ev) => {
        const restored = ev?.detail;
        if (restored && SUPPORTED_LANGUAGE_CODES.includes(restored)) {
          setAppLanguage(restored, { syncToServer: false });
        }
      });
    }

    return i18n;
  })();

  return initPromise;
}

export default i18n;
